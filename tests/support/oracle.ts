import { loadDataset } from "../../scripts/dataset.ts";

/** Written separately from the guardrail service and reading only the raw dataset, so a bug there cannot hide here. */
const { dishes, restaurants } = loadDataset();
export const rawDish = new Map(dishes.map((d) => [d.id, d]));
export const rawRestaurant = new Map(restaurants.map((r) => [r.id, r]));

export function unsafe(dishId: string, diet: string, allergens: string[]): string | null {
  const d = rawDish.get(dishId);
  if (!d) return `${dishId} is not in the dataset`;
  for (const a of allergens) if ((d.allergens as string[]).includes(a)) return `${d.name} contains ${a}`;
  if (diet === "veg" && d.veg_type !== "veg") return `${d.name} is ${d.veg_type}`;
  if (diet === "eggetarian" && d.veg_type === "nonveg") return `${d.name} is nonveg`;
  if (diet === "jain" && !d.jain_friendly) return `${d.name} is not Jain-friendly`;
  return null;
}
export const dishesWhere = (fn: (d: (typeof dishes)[number], r: (typeof restaurants)[number]) => boolean) =>
  dishes.filter((d) => fn(d, rawRestaurant.get(d.restaurant_id)!));
