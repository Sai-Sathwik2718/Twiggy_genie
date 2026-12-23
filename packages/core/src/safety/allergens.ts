import { LABELLED_ALLERGENS } from "@twiggy/shared";

/** `fish` is not labelled in the dataset, so we work it out from dish names. */
export const TRACKED_ALLERGENS = [...LABELLED_ALLERGENS, "fish"] as const;

const ALIASES: Record<string, string[]> = {
  peanut: ["peanut"], groundnut: ["peanut"], moongphali: ["peanut"], mungfali: ["peanut"],
  nut: ["peanut", "tree_nut"], tree_nut: ["tree_nut"], treenut: ["tree_nut"], cashew: ["tree_nut"], almond: ["tree_nut"],
  walnut: ["tree_nut"], pistachio: ["tree_nut"], kaju: ["tree_nut"], badam: ["tree_nut"], pista: ["tree_nut"],
  dairy: ["dairy"], milk: ["dairy"], lactose: ["dairy"], cheese: ["dairy"], paneer: ["dairy"], butter: ["dairy"],
  ghee: ["dairy"], cream: ["dairy"], curd: ["dairy"], doodh: ["dairy"],
  gluten: ["gluten"], wheat: ["gluten"], maida: ["gluten"], celiac: ["gluten"], coeliac: ["gluten"],
  soy: ["soy"], soya: ["soy"], soybean: ["soy"],
  egg: ["egg"], anda: ["egg"],
  shellfish: ["shellfish"], prawn: ["shellfish"], shrimp: ["shellfish"], crab: ["shellfish"], lobster: ["shellfish"],
  crustacean: ["shellfish"], jhinga: ["shellfish"],
  fish: ["fish"], seafood: ["shellfish", "fish"],
};
export const ALLERGEN_WORDS = Object.keys(ALIASES);

/**
 * Maps "Peanuts", "tree nuts", "milk" and so on to the names used on dishes. Without this,
 * a profile saying "peanuts" would never match a dish labelled "peanut" and the check would
 * silently pass. Unknown allergens are kept so that they can be reported, never dropped.
 */
export function normalizeAllergens(input: readonly string[]): string[] {
  const out = new Set<string>();
  for (const raw of input) {
    const key = raw.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/_?allerg(y|ies|ic)$/, "").slice(0, 40);
    if (!key || key === "none") continue;
    const singular = key.replace(/s$/, "");
    for (const a of ALIASES[key] ?? ALIASES[singular] ?? [key]) out.add(a);
  }
  return [...out];
}

/** Allergens we hold no data for, such as sesame. The user must be told these are unverified. */
export const untrackedAllergens = (allergens: readonly string[]) =>
  allergens.filter((a) => !(TRACKED_ALLERGENS as readonly string[]).includes(a));

const NAME_RULES: [RegExp, string][] = [
  [/peanut|groundnut/i, "peanut"],
  [/prawn|shrimp|crab|lobster|squid/i, "shellfish"],
  [/\bfish\b|surmai|pomfret|salmon|tuna/i, "fish"],
  [/\begg\b|omelet/i, "egg"],
  [/paneer|butter chicken|butter masala|cheese|custard|rasmalai|makhani|lassi|kulfi/i, "dairy"],
  [/noodle|paratha|naan|\broti\b|\bpav\b|bhature/i, "gluten"],
  [/manchurian|schezwan|\bsoya?\b|tofu/i, "soy"],
  [/cashew|kaju|almond|badam|pista|walnut/i, "tree_nut"],
];
/** Second line of defence against a dish that is missing a label its own name gives away. */
export const allergensInName = (name: string) => NAME_RULES.filter(([re]) => re.test(name)).map(([, a]) => a);
