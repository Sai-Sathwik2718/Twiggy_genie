import { ALLERGEN_WORDS, normalizeAllergens } from "./allergens.ts";

/**
 * Finds the foods a sentence rules out: "allergic to soy and milk", "no peanuts or dairy", "egg-free".
 * Search text from any client and messages to Genie are both read here, so they cannot disagree.
 */

/** Things people leave out that are not tracked allergens. They are matched against dish names and reported as unverified. */
const INGREDIENTS = "onion garlic mushroom potato tomato capsicum sesame mustard coriander coconut brinjal chicken mutton beef pork".split(" ");
const FOOD = [...ALLERGEN_WORDS.map((w) => w.replace("_", "[ -]?")), ...INGREDIENTS].sort((a, b) => b.length - a.length).map((w) => `${w}(?:e?s)?`).join("|");
/** Each space must be matched in only one way. With two, "egg, egg, egg, ..." takes twice as long for every item and stops the server. */
const JOIN = "\\s*(?:,\\s*(?:(?:and|or)\\s+)?|(?:and|or)\\s+|[&/]\\s*)(?:no\\s+)?";
const LIST = `(?:${FOOD})(?:${JOIN}(?:${FOOD}))*`;
const ALLERGY = new RegExp(
  `(?<!not )\\ballergic (?:to|from) (?:the |any |all )?(${LIST})\\b|\\b(${LIST})[ -](?:allerg(?:y|ies|ic)|intoleran(?:t|ce))\\b|\\b(${LIST}) se allerg(?:y|ic)\\b`, "g");
/** An allergy to something we do not know, such as kiwi, must still reach the server. */
const UNKNOWN_ALLERGY = /(?<!not )\ballergic (?:to|from) (?:the |any |all )?([a-z]+)/g;
const AVOID = new RegExp(
  `\\b(?:no|without|avoid(?:ing)?|bina|skip|exclude|(?:cant|cannot|can not|dont|do not|never) (?:eat|have|want|like)) (?:any |the )?(${LIST})\\b|\\b(${LIST})[ -]free\\b|\\b(${LIST}) (?:nahi|nahin|mat)\\b`, "g");

const NOT_FOOD = /^(it|that|this|them|those|these|anything|nothing|something|food|certain|some|many)$/;
const singular = (w: string) => w.replace(/(?<=o)es$|(?<![sui])s$/, "");
const listed = (re: RegExp, text: string) =>
  [...text.matchAll(re)].flatMap((m) => (m[1] ?? m[2] ?? m[3] ?? "").split(/\s*(?:,|\band\b|\bor\b|&|\/)\s*/)).map((s) => s.replace(/^no\s+/, "").trim()).filter(Boolean);
const names = (found: string[]) => normalizeAllergens(found.map(singular));

/** `rest` is the text without these phrases, so that "no peanuts" is not then read as a wish for peanuts. */
export function readStated(message: string): { allergies: string[]; avoid: string[]; rest: string } {
  const text = message.toLowerCase().replace(/[’']/g, "");
  const known = text.replace(ALLERGY, " ");
  const unknown = [...known.matchAll(UNKNOWN_ALLERGY)].map((m) => m[1]!).filter((w) => !NOT_FOOD.test(w));
  return {
    allergies: names([...listed(ALLERGY, text), ...unknown]),
    avoid: names([...listed(AVOID, text), ...(/\bvegan\b/.test(text) ? ["dairy", "egg"] : [])]),
    rest: known.replace(UNKNOWN_ALLERGY, " ").replace(AVOID, " "),
  };
}
