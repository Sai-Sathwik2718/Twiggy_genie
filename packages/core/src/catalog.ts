import type { Db } from "./db.ts";
import { DomainError } from "./errors.ts";
import type { Dish, Restaurant } from "./generated/client.ts";
import { distanceKm, normalizeCity, travelMinutes } from "./geo.ts";
import { matches, parseQuery, tokenize } from "./query.ts";
import { untrackedAllergens } from "./safety/allergens.ts";
import { combineLimits, violations, type RequestLimits } from "./safety/guardrails.ts";
import type { User } from "./users.ts";

export interface SearchInput extends RequestLimits {
  query?: string;
  city?: string;
  cuisine?: string;
  veg_only?: boolean;
  min_price?: number;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  sort_by?: "best" | "rating" | "price" | "eta";
  limit?: number;
}

const dishView = (d: Dish, travel: number) => ({
  dish_id: d.id, name: d.name, price: d.price, veg_type: d.vegType, jain_friendly: d.jainFriendly, spice_level: d.spiceLevel,
  allergens: d.allergens, rating: d.rating, prep_minutes: d.prepMinutes, eta_minutes: d.prepMinutes + travel,
});
const restaurantView = (r: Restaurant, user: User) => ({
  restaurant_id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, rating: r.rating, price_band: r.priceBand, is_open: r.isOpen,
  open_hours: r.openHours, description: r.description, distance_km: Math.round(distanceKm(r, user) * 10) / 10, travel_minutes: travelMinutes(r, user),
});

/** "Paneer Biryani (Large)" and "Paneer Biryani" are one thing when explaining a refusal. */
const baseName = (name: string) => name.replace(/ \((Regular|Large|Special|Combo)\)$/, "");

export class Catalog {
  private readonly db: Db;
  /** Dishes change only when the catalogue is seeded, so one city's list is kept briefly. Open/closed is always read live. */
  private readonly dishes = new Map<string, { until: number; rows: Promise<Dish[]> }>();
  private soldIn: Promise<{ name: string; cuisine: string; city: string }[]> | undefined;
  constructor(db: Db) {
    this.db = db;
  }

  /** Cities that sell something matching the text. No city sells everything: Pune, for one, has no biryani. */
  private async citiesSelling(tokens: string[]): Promise<string[]> {
    if (!tokens.length) return [];
    this.soldIn ??= this.db.$queryRaw`SELECT DISTINCT d.name, r.cuisine, r.city FROM dishes d JOIN restaurants r ON r.id = d."restaurantId"`;
    this.soldIn.catch(() => (this.soldIn = undefined));
    return [...new Set((await this.soldIn).filter((x) => matches(tokens, `${x.name} ${x.cuisine}`)).map((x) => x.city))].sort();
  }

  private cityDishes(city: string): Promise<Dish[]> {
    const hit = this.dishes.get(city);
    if (hit && hit.until > Date.now()) return hit.rows;
    const rows = this.db.dish.findMany({ where: { restaurant: { city } } });
    rows.catch(() => this.dishes.delete(city));
    this.dishes.set(city, { until: Date.now() + 60_000, rows });
    return rows;
  }

  async search(user: User, input: SearchInput) {
    const parsed = parseQuery(input.query ?? "");
    const city = input.city ? normalizeCity(input.city) : user.city;
    const limits = combineLimits(user, { diet: input.diet, avoid_allergens: [...(input.avoid_allergens ?? []), ...parsed.avoid] });
    if (input.veg_only) limits.diets.push("veg");
    if (parsed.diet) limits.diets.push(parsed.diet);
    // The user's own budget applies unless this request names a price.
    const maxPrice = input.max_price ?? parsed.maxPrice ?? user.budget ?? undefined;
    const maxEta = input.max_eta_minutes ?? parsed.maxEta;
    const minSpice = input.min_spice ?? parsed.minSpice;
    const maxSpice = input.max_spice ?? parsed.maxSpice;

    const [restaurants, dishes] = await Promise.all([this.db.restaurant.findMany({ where: { city } }), this.cityDishes(city)]);
    const byId = new Map(restaurants.map((r) => [r.id, r]));
    // "6 prawn curries": how many is not part of a dish's name. Restaurant names, which do have numbers, are read from the text.
    const words = parsed.tokens.filter((t) => !/^\d+$/.test(t));
    const tokens = words.length ? words : parsed.tokens;
    const text = ` ${(input.query ?? "").toLowerCase().replace(/[^\w ]/g, " ")} `;
    const named = restaurants.filter((r) => text.includes(` ${r.name.toLowerCase()} `));

    let candidates: Dish[];
    let similar: string[] = [];
    let soldElsewhere = false;
    if (named.length) {
      // "paneer from Spice House 94": the other words narrow the menu when something on it matches them.
      const ids = new Set(named.map((r) => r.id));
      const nameTokens = new Set(named.flatMap((r) => tokenize(r.name)));
      const rest = tokens.filter((t) => !nameTokens.has(t));
      const menu = dishes.filter((d) => ids.has(d.restaurantId));
      const narrowed = menu.filter((d) => matches(rest, d.name));
      candidates = narrowed.length ? narrowed : menu;
    } else {
      candidates = dishes.filter((d) => matches(tokens, `${d.name} ${byId.get(d.restaurantId)?.cuisine}`));
      if (!candidates.length) {
        soldElsewhere = (await this.citiesSelling(tokens)).length > 0;
        if (!soldElsewhere) similar = await this.similarNames(tokens);
      }
    }
    if (input.cuisine) {
      const want = tokenize(input.cuisine);
      candidates = candidates.filter((d) => matches(want, byId.get(d.restaurantId)?.cuisine ?? ""));
    }

    const excluded: Record<string, number> = {};
    const blocked = new Map<string, string>();
    const groups = new Map<string, ReturnType<typeof dishView>[]>();
    for (const d of candidates) {
      const r = byId.get(d.restaurantId);
      if (!r) continue;
      const view = dishView(d, travelMinutes(r, user));
      const bad = violations(d, limits);
      const reason = bad.length ? (bad[0]!.code === "ALLERGEN" ? "allergen" : "diet")
        : !r.isOpen ? "restaurant_closed"
        : minSpice !== undefined && d.spiceLevel < minSpice ? "not_spicy_enough"
        : maxSpice !== undefined && d.spiceLevel > maxSpice ? "too_spicy"
        : maxPrice !== undefined && d.price > maxPrice ? "over_price"
        : input.min_price !== undefined && d.price < input.min_price ? "under_price"
        : input.min_rating !== undefined && r.rating < input.min_rating ? "low_rating"
        : maxEta !== undefined && view.eta_minutes > maxEta ? "too_slow"
        : null;
      if (reason === null) groups.set(r.id, [...(groups.get(r.id) ?? []), view]);
      else {
        excluded[reason] = (excluded[reason] ?? 0) + 1;
        if (bad.length && blocked.size < 5) blocked.set(baseName(d.name), bad.map((b) => b.reason).join("; "));
      }
    }

    const sort = input.sort_by ?? "best";
    const score = (d: ReturnType<typeof dishView>, rating: number) =>
      sort === "price" ? -d.price : sort === "eta" ? -d.eta_minutes : sort === "rating" ? rating * 10 + d.rating
        : d.rating * 0.6 + rating * 0.4 - d.eta_minutes / 60;
    const ranked = [...groups].map(([id, list]) => {
      const r = byId.get(id)!;
      list.sort((a, b) => score(b, r.rating) - score(a, r.rating) || a.dish_id.localeCompare(b.dish_id));
      return { score: score(list[0]!, r.rating), view: { ...restaurantView(r, user), matching_dish_count: list.length, matching_dishes: list.slice(0, 4) } };
    }).sort((a, b) => b.score - a.score || a.view.restaurant_id.localeCompare(b.view.restaurant_id));

    const notes: string[] = [];
    if (city !== user.city) notes.push(`These restaurants are in ${city}. The user's address is in ${user.city}, so they cannot deliver.`);
    if (soldElsewhere) notes.push(`No restaurant in ${city} sells "${input.query}". Tell the user this, then offer the closest thing that is available: search again with one main ingredient or a cuisine.`);
    else if (similar.length) notes.push(`No dish or restaurant matches "${input.query}". Similar restaurant names: ${similar.join(", ")}. Ask the user which one they meant.`);
    else if (!candidates.length) notes.push("Nothing matches this text. Try fewer words, a cuisine, or no query.");
    else if (!ranked.length) notes.push("Dishes matched, but all were left out for the reasons counted in `excluded`. Tell the user why, then offer an alternative.");
    if (blocked.size) notes.push("`blocked_examples` matched but are unsafe for this user. Use them only to explain. Never offer them.");
    const unverified = untrackedAllergens(limits.allergens);
    if (unverified.length) notes.push(`Twiggy has no data on ${unverified.join(", ")}. Warn the user that this cannot be verified.`);

    return {
      applied_filters: {
        city, diets: limits.diets.filter((d, i, all) => all.indexOf(d) === i), avoiding_allergens: limits.allergens, max_price: maxPrice ?? null,
        min_spice: minSpice ?? null, max_spice: maxSpice ?? null, max_eta_minutes: maxEta ?? null,
      },
      total_restaurants: ranked.length,
      restaurants: ranked.slice(0, input.limit ?? 5).map((r) => r.view),
      excluded,
      blocked_examples: [...blocked].map(([name, reason]) => ({ name, reason })),
      notes,
    };
  }

  private async similarNames(tokens: string[]): Promise<string[]> {
    const words = tokens.filter((t) => !/^\d+$/.test(t));
    if (!words.length) return [];
    const all = await this.db.restaurant.findMany({ select: { name: true, city: true }, orderBy: { id: "asc" } });
    return all.filter((r) => words.filter((w) => tokenize(r.name).includes(w)).length >= Math.min(2, words.length)).map((r) => `${r.name} (${r.city})`).slice(0, 5);
  }

  async menu(user: User, restaurantId: string, extra: RequestLimits = {}) {
    const r = await this.db.restaurant.findUnique({ where: { id: restaurantId.trim().toUpperCase() }, include: { dishes: { orderBy: { id: "asc" } } } });
    if (!r) throw new DomainError("RESTAURANT_NOT_FOUND", `No restaurant with id "${restaurantId}".`, 404);
    const limits = combineLimits(user, extra);
    const travel = travelMinutes(r, user);
    const dishes = r.dishes.map((d) => {
      const reasons = violations(d, limits).map((v) => v.reason);
      return { ...dishView(d, travel), safe_for_user: reasons.length === 0, unsafe_reasons: reasons };
    });
    const notes: string[] = [];
    if (!r.isOpen) notes.push("This restaurant is closed and cannot take orders.");
    if (r.city !== user.city) notes.push(`This restaurant is in ${r.city} and cannot deliver to the user's address in ${user.city}.`);
    if (dishes.some((d) => !d.safe_for_user)) notes.push("Dishes with safe_for_user=false break the user's diet or allergens. Never recommend them. add_to_cart refuses them.");
    return { restaurant: restaurantView(r, user), dishes, notes };
  }
}
