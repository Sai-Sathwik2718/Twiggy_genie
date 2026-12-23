import { DIETS } from "@twiggy/shared";
import { DomainError } from "../errors.ts";
import { normalizeAllergens } from "./allergens.ts";

/**
 * The guardrail service. Every rule about what a user may be served is decided here, and
 * search, menu, cart, preview and order all call it. No prompt or tool argument can relax it.
 */
export type Diet = (typeof DIETS)[number];

/** A second yes is needed above this total. */
export const HIGH_VALUE_RUPEES = 2000;

export interface DishFacts { id: string; name: string; vegType: "veg" | "egg" | "nonveg"; jainFriendly: boolean; allergens: string[] }
export interface Limits { diets: Diet[]; allergens: string[] }
/** Extra limits stated for one request. */
export interface RequestLimits { diet?: Diet; avoid_allergens?: string[] }
export interface Violation { code: "ALLERGEN" | "DIET"; reason: string }

export function normalizeDiet(raw: string): Diet {
  const d = raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (d === "nonveg" || d === "nonvegetarian") return "nonveg";
  if (d === "veg" || d === "vegetarian") return "veg";
  if (d === "eggetarian") return "eggetarian";
  if (d === "jain") return "jain";
  throw new DomainError("INVALID_DIET", `Unknown diet "${raw}". Use one of: ${DIETS.join(", ")}.`);
}

/** Request limits are added to the profile. They can never remove anything from it. */
export const combineLimits = (user: { diet: Diet; allergens: string[] }, extra: RequestLimits = {}): Limits => ({
  diets: [...new Set([user.diet, ...(extra.diet ? [extra.diet] : [])])],
  allergens: [...new Set([...user.allergens, ...normalizeAllergens(extra.avoid_allergens ?? [])])],
});

const allows = (diet: Diet, d: DishFacts) =>
  diet === "nonveg" ||
  (diet === "eggetarian" && d.vegType !== "nonveg") ||
  (diet === "veg" && d.vegType === "veg") ||
  (diet === "jain" && d.vegType === "veg" && d.jainFriendly);

export function violations(d: DishFacts, limits: Limits): Violation[] {
  const out: Violation[] = [];
  for (const a of limits.allergens) {
    const label = a.replace(/_/g, " ");
    // The name check also covers allergens the dataset does not track, such as "sesame".
    if (d.allergens.includes(a) || d.name.toLowerCase().includes(label)) out.push({ code: "ALLERGEN", reason: `contains ${label}` });
  }
  const broken = limits.diets.find((diet) => !allows(diet, d));
  if (broken) {
    const kind = { veg: "vegetarian but not Jain-friendly", egg: "made with egg", nonveg: "non-vegetarian" }[d.vegType];
    out.push({ code: "DIET", reason: `${kind}, so it does not fit a ${broken} diet` });
  }
  return out;
}

export function assertAllowed(d: DishFacts, limits: Limits) {
  const bad = violations(d, limits);
  if (!bad.length) return;
  const reasons = bad.map((b) => b.reason);
  throw new DomainError(bad[0]!.code === "ALLERGEN" ? "ALLERGEN_BLOCKED" : "DIET_BLOCKED",
    `${d.name} (${d.id}) is not allowed for this user: ${reasons.join("; ")}. This cannot be overridden. Explain why and offer a safe alternative.`,
    422, { dish_id: d.id, reasons });
}

/** Reasons an order needs a second, separate yes. Empty when one is enough. */
export function stepUpReasons(total: number, budget: number | null): string[] {
  const reasons: string[] = [];
  if (total > HIGH_VALUE_RUPEES) reasons.push(`the total of ₹${total} is above ₹${HIGH_VALUE_RUPEES}`);
  if (budget !== null && total > budget) reasons.push(`the total of ₹${total} is above the user's budget of ₹${budget}`);
  return reasons;
}
