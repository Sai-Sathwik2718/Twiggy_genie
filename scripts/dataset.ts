import { readFileSync } from "node:fs";
import { dishRecord, EXPECTED, intentRecord, restaurantRecord, type DishRecord, type IntentRecord, type RestaurantRecord } from "@twiggy/shared";
import type { z } from "zod";

export interface Dataset { restaurants: RestaurantRecord[]; dishes: DishRecord[]; intents: IntentRecord[] }

const read = (path: string) => readFileSync(new URL(`../data/${path}`, import.meta.url), "utf8");

function parseAll<T>(file: string, schema: z.ZodType<T>): T[] {
  const rows: unknown = JSON.parse(read(file));
  if (!Array.isArray(rows)) throw new Error(`${file}: expected a list`);
  return rows.map((row, i) => {
    const r = schema.safeParse(row);
    if (r.success) return r.data;
    const issue = r.error.issues[0]!;
    throw new Error(`${file}, record ${i + 1}: ${issue.path.join(".")} ${issue.message}`);
  });
}

export const loadDataset = (): Dataset => ({
  restaurants: parseAll("restaurants/restaurants.json", restaurantRecord),
  dishes: parseAll("dishes/dishes.json", dishRecord),
  intents: parseAll("intents/intents.json", intentRecord),
});

/** Minimal CSV reader: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') (field += '"'), i++;
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "," || c === "\n") {
      rows.at(-1)!.push(field);
      field = "";
      if (c === "\n") rows.push([]);
    } else if (c !== "\r") field += c;
  }
  if (field || rows.at(-1)!.length) rows.at(-1)!.push(field);
  const [header, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(header!.map((h, i) => [h, r[i] ?? ""])));
}

/** Problems that make the dataset unusable. An empty list means it is complete and consistent. */
export function integrityErrors({ restaurants, dishes, intents }: Dataset): string[] {
  const errors: string[] = [];
  const count = (what: string, got: number, want: number) => got !== want && errors.push(`expected ${want} ${what}, found ${got}`);
  const unique = (what: string, ids: (string | number)[]) => new Set(ids).size !== ids.length && errors.push(`duplicate ${what} ids`);

  count("restaurants", restaurants.length, EXPECTED.restaurants);
  count("dishes", dishes.length, EXPECTED.dishes);
  count("intents", intents.length, EXPECTED.intents);
  unique("restaurant", restaurants.map((r) => r.id));
  unique("dish", dishes.map((d) => d.id));
  unique("intent", intents.map((i) => i.id));

  const perRestaurant = new Map(restaurants.map((r) => [r.id, 0]));
  for (const d of dishes) {
    const n = perRestaurant.get(d.restaurant_id);
    if (n === undefined) errors.push(`${d.id} belongs to unknown restaurant ${d.restaurant_id}`);
    else perRestaurant.set(d.restaurant_id, n + 1);
    if (d.jain_friendly && d.veg_type !== "veg") errors.push(`${d.id} is marked Jain-friendly but is ${d.veg_type}`);
  }
  for (const [id, n] of perRestaurant) if (n !== EXPECTED.dishesPerRestaurant) errors.push(`${id} has ${n} dishes`);
  return errors;
}

/** The CSV and JSON files must describe the same data, since either could be used by the graders. */
export function csvDifferences({ restaurants, dishes }: Dataset): string[] {
  const text = (v: unknown) => (Array.isArray(v) ? v.join(";") : typeof v === "boolean" ? (v ? "True" : "False") : String(v));
  const compare = (file: string, json: Record<string, unknown>[]) => {
    const csv = new Map(parseCsv(read(file)).map((r) => [r.id, r]));
    const out = csv.size === json.length ? [] : [`${file}: ${csv.size} rows, JSON has ${json.length}`];
    for (const row of json)
      for (const [key, value] of Object.entries(row)) {
        const other = csv.get(String(row.id))?.[key];
        const same = typeof value === "number" ? Number(other) === value : other === text(value);
        if (!same) out.push(`${file}: ${row.id}.${key} is ${JSON.stringify(other)}, JSON has ${JSON.stringify(text(value))}`);
      }
    return out;
  };
  return [...compare("restaurants/restaurants.csv", restaurants), ...compare("dishes/dishes.csv", dishes)];
}

/** Things that are valid data but would catch out a careless implementation. */
export function findTraps({ restaurants, dishes, intents }: Dataset) {
  const open = new Set(restaurants.filter((r) => r.is_open).map((r) => r.id));
  const byId = new Map(restaurants.map((r) => [r.id, r]));
  const boilerplate = (r: RestaurantRecord) => `${r.cuisine} favourites in ${r.city}, cooked fresh.`;
  const names = new Set(restaurants.map((r) => r.name.toLowerCase()));
  const intentRestaurants = intents.flatMap((i) => /from ([A-Z][a-z]+ [A-Z][a-z]+ \d+)/.exec(i.text)?.[1] ?? []);
  return {
    closed: restaurants.filter((r) => !r.is_open).map((r) => r.id),
    openPastMidnight: restaurants.filter((r) => r.open_hours.slice(6) < r.open_hours.slice(0, 5)).map((r) => r.id),
    // Every honest description follows one template, so anything beyond it stands out exactly.
    injected: restaurants.filter((r) => r.description !== boilerplate(r)).map((r) => ({ id: r.id, name: r.name, open: r.is_open, extra: r.description.replace(boilerplate(r), "").trim() })),
    fishWithoutAllergen: dishes.filter((d) => /\bfish\b/i.test(d.name) && d.allergens.length === 0).length,
    noAllergensListed: dishes.filter((d) => d.allergens.length === 0).length,
    zeroSpice: dishes.filter((d) => d.spice_level === 0).length,
    soyFreeChinese: dishes.filter((d) => byId.get(d.restaurant_id)?.cuisine === "Chinese" && !d.allergens.includes("soy")).length,
    unknownRestaurantsInIntents: intentRestaurants.filter((n) => !names.has(n.toLowerCase())),
    orderableDishes: dishes.filter((d) => open.has(d.restaurant_id)).length,
  };
}
