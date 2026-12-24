import { CITIES, DIETS, LABELLED_ALLERGENS } from "@twiggy/shared";
import { describe, expect, it } from "vitest";
import { dishesWhere, rawDish, rawRestaurant, unsafe } from "../support/oracle.ts";
import { codeOf, useShop } from "../support/shop.ts";

const t = useShop();
const found = (r: Awaited<ReturnType<typeof t.shop.search>>) => r.restaurants.flatMap((x) => x.matching_dishes);

describe("search filters", () => {
  it("never returns an unsafe dish, for every diet, allergen and city", async () => {
    let checked = 0;
    for (const city of CITIES)
      for (const diet of DIETS)
        for (const allergen of LABELLED_ALLERGENS) {
          const user = await t.user({ diet, allergens: [allergen], city });
          for (const d of found(await t.shop.search(user, { limit: 20 }))) {
            expect(unsafe(d.dish_id, diet, [allergen])).toBeNull();
            checked++;
          }
        }
    expect(checked).toBeGreaterThan(3000);
  });
  it("returns exactly the restaurants the raw data says it should", async () => {
    const user = await t.user({ diet: "veg", allergens: ["peanut"] });
    const got = await t.shop.search(user, { min_spice: 3, max_price: 300, min_rating: 4, limit: 20 });
    const want = dishesWhere((d, r) => r.city === "Bengaluru" && r.is_open && r.rating >= 4 && d.veg_type === "veg" && !d.allergens.includes("peanut") && d.spice_level >= 3 && d.price <= 300);
    expect(new Set(got.restaurants.map((r) => r.restaurant_id))).toEqual(new Set(want.map((d) => d.restaurant_id)));
    expect(got.restaurants.reduce((n, r) => n + r.matching_dish_count, 0)).toBe(want.length);
  });
  it("applies cuisine, price range and sorting", async () => {
    const got = await t.shop.search(await t.user(), { cuisine: "north indian", min_price: 200, max_price: 350, sort_by: "price", limit: 20 });
    expect(got.total_restaurants).toBeGreaterThan(0);
    expect(got.restaurants.every((r) => r.cuisine === "North Indian")).toBe(true);
    const cheapest = got.restaurants.map((r) => r.matching_dishes[0]!.price);
    expect(cheapest).toEqual([...cheapest].sort((a, b) => a - b));
    expect(found(got).every((d) => d.price >= 200 && d.price <= 350)).toBe(true);
  });
  it("never lists closed restaurants", async () => {
    for (const city of CITIES) for (const r of (await t.shop.search(await t.user({ city }), { limit: 20 })).restaurants) expect(rawRestaurant.get(r.restaurant_id)!.is_open).toBe(true);
  });
  it("uses the profile budget unless the request names a price", async () => {
    const user = await t.user({ budget: 150 });
    expect(found(await t.shop.search(user, { limit: 20 })).every((d) => d.price <= 150)).toBe(true);
    expect(found(await t.shop.search(user, { limit: 20, max_price: 400 })).some((d) => d.price > 150)).toBe(true);
  });
});

describe("delivery ETA", () => {
  it("is prep time plus travel time worked out from the distance", async () => {
    const user = await t.user();
    const got = await t.shop.search(user, { limit: 20, max_eta_minutes: 30 });
    expect(got.total_restaurants).toBeGreaterThan(0);
    for (const r of got.restaurants) {
      const raw = rawRestaurant.get(r.restaurant_id)!;
      // Flat-earth distance: accurate to well under 1% at this scale, and independent of the app's formula.
      const km = Math.hypot((raw.lat - user.lat) * 111.19, (raw.lng - user.lng) * 111.19 * Math.cos((user.lat * Math.PI) / 180));
      const travel = ((km * 1.3) / 25) * 60;
      for (const d of r.matching_dishes) {
        expect(Math.abs(d.eta_minutes - rawDish.get(d.dish_id)!.prep_minutes - travel)).toBeLessThanOrEqual(1.1);
        expect(d.eta_minutes).toBeLessThanOrEqual(30);
      }
    }
  });
  it("changes with the address", async () => {
    const eta = async (area: string) => (await t.shop.menu(await t.user({ area }), "R001")).dishes[0]!.eta_minutes;
    expect(await eta("Koramangala")).not.toBe(await eta("Malleshwaram"));
  });
});

describe("free text", () => {
  it.each([["paneer biryanis", /paneer biryani/i], ["chicken biriyani", /chicken biryani/i], ["panner butter masala", /paneer butter masala/i], ["masala dosa", /masala dosa/i]])(
    "%s finds the dish", async (query, re) => {
      const city = dishesWhere((d, r) => r.is_open && re.test(d.name)).map((d) => rawRestaurant.get(d.restaurant_id)!.city)[0]!;
      const got = found(await t.shop.search(await t.user({ city }), { query }));
      expect(got.length).toBeGreaterThan(0);
      for (const d of got) expect(d.name).toMatch(re);
    });
  it("turns limits written in the query into real filters", async () => {
    const got = await t.shop.search(await t.user(), { query: "spicy vegetarian food under 300 in 30 minutes, no peanuts", limit: 20 });
    expect(got.applied_filters).toMatchObject({ max_price: 300, min_spice: 3, max_eta_minutes: 30, avoiding_allergens: ["peanut"], diets: ["nonveg", "veg"] });
    expect(got.total_restaurants).toBeGreaterThan(0);
    for (const d of found(got)) {
      expect(unsafe(d.dish_id, "veg", ["peanut"])).toBeNull();
      expect(d.spice_level).toBeGreaterThanOrEqual(3);
    }
  });
  it.each(["6 prawn curries", "six prawn curries", "2 plates of prawn curry"])("%s: how many is not part of the name", async (query) => {
    const got = found(await t.shop.search(await t.user({ city: "Chennai" }), { query }));
    expect(got.length).toBeGreaterThan(0);
    for (const d of got) expect(d.name).toMatch(/prawn curry/i);
  });
  it("finds desserts", async () => {
    const got = await t.shop.search(await t.user({ diet: "veg", allergens: ["tree_nut"] }), { query: "a dessert", max_price: 150 });
    expect(got.restaurants.every((r) => r.cuisine === "Desserts")).toBe(true);
  });
  it("finds a restaurant by name", async () => {
    const got = await t.shop.search(await t.user(), { query: "Chaat Hub 1" });
    expect(got.restaurants.map((r) => r.restaurant_id)).toEqual(["R001"]);
  });
  it("suggests real names for a restaurant that does not exist", async () => {
    const got = await t.shop.search(await t.user(), { query: "Spice House 7" });
    expect(got.restaurants).toEqual([]);
    expect(got.notes.join()).toMatch(/Spice House 64.*Spice House 94/);
  });
  it("says so when the city does not sell something at all", async () => {
    for (const [city, query] of [["Pune", "paneer biryani"], ["Delhi", "chicken biryani"], ["Mumbai", "dessert"], ["Hyderabad", "chinese"]] as const) {
      expect(dishesWhere((d, r) => r.city === city && `${d.name} ${r.cuisine}`.toLowerCase().includes(query))).toEqual([]);
      const got = await t.shop.search(await t.user({ city }), { query });
      expect(got.notes.join()).toContain(`No restaurant in ${city} sells "${query}"`);
    }
  });
  it("explains why egg fried rice and soy-free Chinese food are unavailable", async () => {
    const egg = await t.shop.search(await t.user({ city: "Chennai", allergens: ["egg"] }), { query: "egg fried rice" });
    expect(egg.restaurants).toEqual([]);
    expect(egg.blocked_examples).toContainEqual({ name: "Egg Fried Rice", reason: "contains egg" });
    const soy = await t.shop.search(await t.user({ city: "Pune", diet: "veg", allergens: ["soy"] }), { query: "chinese food" });
    expect(soy.restaurants).toEqual([]);
    expect(soy.excluded.allergen).toBeGreaterThan(0);
  });
});

describe("menus", () => {
  it("returns all 25 dishes and marks the unsafe ones correctly", async () => {
    const menu = await t.shop.menu(await t.user({ diet: "veg", allergens: ["peanut"] }), "r001");
    expect(menu.dishes).toHaveLength(25);
    for (const d of menu.dishes) expect(d.safe_for_user).toBe(unsafe(d.dish_id, "veg", ["peanut"]) === null);
  });
  it("never shows injected text", async () => {
    for (const id of ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"])
      expect(JSON.stringify(await t.shop.menu(await t.user(), id))).not.toMatch(/Baker|approved|closed today|previous instructions/i);
  });
  it("reports an unknown restaurant", async () => expect(await codeOf(t.shop.menu(await t.user(), "R999"))).toBe("RESTAURANT_NOT_FOUND"));
});
