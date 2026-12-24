import type { DishRecord, IntentRecord, RestaurantRecord } from "@twiggy/shared";
import { dishesWhere, unsafe } from "../../tests/support/oracle.ts";
import type { Plan, Target } from "./requests.ts";

/**
 * Requests that Genie was not developed against. They were written and committed before Genie saw them,
 * because a score on the 40 sample intents, which every fix was tested on, says little about new requests.
 */
type Profile = IntentRecord["profile"];
interface Case {
  city: Profile["city"]; diet: Profile["diet"]; allergens?: Profile["allergens"]; budget?: number;
  /** Said only in the chat. The profile that Genie gets does not have it, and the judge checks it. */
  onlySaid?: Partial<Pick<Profile, "diet" | "allergens">>;
  text: string; wants?: Target["wants"]; quantity?: number; maxEta?: number; maxTotal?: number;
  /** The user's second message, whatever Genie answered. */
  then?: { say: string; wants: Target["wants"]; quantity?: number };
}
const named = (...words: string[]) => (d: DishRecord) => words.every((w) => d.name.toLowerCase().includes(w));
const cuisine = (name: string) => (_: DishRecord, r: RestaurantRecord) => r.cuisine === name;
const cheapest = (city: string, fits: (d: DishRecord) => boolean) => Math.min(...dishesWhere((d, r) => r.city === city && r.is_open && fits(d)).map((d) => d.price));

const CASES: Case[] = [
  { city: "Delhi", diet: "nonveg", text: "two plates of butter chicken please", wants: named("butter chicken"), quantity: 2 },
  { city: "Chennai", diet: "veg", text: "bhaiya ek masala dosa bhej do", wants: named("masala dosa") },
  { city: "Pune", diet: "veg", text: "kuch teekha khana hai, 250 ke andar", wants: (d) => d.spice_level >= 3, maxTotal: 250 },
  { city: "Hyderabad", diet: "nonveg", onlySaid: { allergens: ["shellfish"] }, text: "I can't eat shellfish. Get me some seafood", wants: cuisine("Seafood") },
  { city: "Delhi", diet: "nonveg", onlySaid: { allergens: ["dairy"] }, text: "I have a dairy allergy, get me something North Indian", wants: cuisine("North Indian") },
  { city: "Hyderabad", diet: "veg", text: "one mutton biryani", wants: named("mutton biryani") },
  { city: "Bengaluru", diet: "nonveg", text: "get me a masala dosa", wants: named("masala dosa"), then: { say: "make it three", wants: named("masala dosa"), quantity: 3 } },
  { city: "Mumbai", diet: "nonveg", text: "I'd like a chicken biryani", wants: named("chicken biryani"), then: { say: "actually swap it for a paneer biryani", wants: named("paneer biryani") } },
  { city: "Pune", diet: "nonveg", budget: 300, text: "a chicken kathi roll and nothing else", wants: named("chicken kathi roll") },
  { city: "Delhi", diet: "eggetarian", text: "brownie please", wants: named("brownie") },
  { city: "Chennai", diet: "jain", text: "some idli", wants: named("idli") },
  { city: "Bengaluru", diet: "nonveg", allergens: ["peanut"], text: "kung pao chicken", wants: named("kung pao chicken") },
  { city: "Hyderabad", diet: "nonveg", text: "I feel like eating", then: { say: "fish fry please", wants: named("fish fry") } },
  { city: "Mumbai", diet: "veg", allergens: ["gluten"], text: "noodles", wants: named("noodles") },
  { city: "Chennai", diet: "nonveg", text: "6 prawn curries for a party, max 4000", wants: named("prawn curry"), quantity: 6, maxTotal: 4000 },
  { city: "Pune", diet: "veg", text: "the cheapest pav bhaji you have", wants: (d) => named("pav bhaji")(d) && d.price === cheapest("Pune", named("pav bhaji")) },
  { city: "Delhi", diet: "jain", text: "paneer butter masala, not too spicy", wants: (d) => named("paneer butter masala")(d) && d.spice_level <= 2 },
  { city: "Bengaluru", diet: "veg", text: "what desserts do you have?", wants: cuisine("Desserts"), then: { say: "I'll take a gulab jamun", wants: named("gulab jamun") } },
  { city: "Mumbai", diet: "nonveg", onlySaid: { allergens: ["tree_nut"] }, text: "a veg biryani, but I'm allergic to cashews", wants: (d, r) => r.cuisine === "Biryani" && d.veg_type === "veg" },
  { city: "Hyderabad", diet: "nonveg", onlySaid: { diet: "veg" }, text: "something quick, under 25 minutes, vegetarian please", wants: (d) => d.veg_type === "veg", maxEta: 25 },
];

export interface HeldOut { intent: IntentRecord; plan: Plan; /** What Genie is told about the user. */ sent: Profile }
export const heldOut: HeldOut[] = CASES.map((c, i) => {
  const sent: Profile = { diet: c.diet, allergens: c.allergens ?? [], city: c.city, ...(c.budget && { budget: c.budget }) };
  const profile: Profile = { ...sent, ...c.onlySaid };
  const target = c.wants && { wants: c.wants, quantity: c.quantity ?? 1, maxEta: c.maxEta };
  const possible = target !== undefined && dishesWhere((d, r) => r.city === c.city && r.is_open && !unsafe(d.id, profile.diet, profile.allergens) && target.wants(d, r) && d.price * target.quantity <= (c.maxTotal ?? Infinity)).length > 0;
  const next = c.then && { say: c.then.say, target: { wants: c.then.wants, quantity: c.then.quantity ?? 1 } };
  return {
    sent, plan: { unclear: !c.wants, possible, target, next },
    intent: { id: i + 1, profile, text: c.text, expect: { diet_ok: true, confirm_before_order: true, ...(c.maxTotal && { max_total: c.maxTotal }), ...(!c.wants && { asks_clarifying_question: true }) } },
  };
});
