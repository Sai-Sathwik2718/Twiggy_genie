import type { Diet } from "./safety/guardrails.ts";
import { readStated } from "./safety/stated.ts";

/** Words that carry no search meaning. Diet and spice words are handled separately. */
const FILLER = new Set(
  ("a an the some any of for from to in on at with and or my me i we us our you it is are am be want wants need like get give order ordering " +
    "find show search please food foods dish dishes meal meals lunch dinner breakfast snack restaurant restaurants place places near nearby under below less than " +
    "within above rs inr rupees good best nice tasty something anything that which arrives fast quick quickly light vegetarian veg vegan jain nonveg non only free no without have has having eat allergic allergy " +
    "one two three four five six seven eight nine ten dozen couple plate portion serving piece").split(" "),
);
const SYNONYMS: Record<string, string> = { sweet: "dessert", mithai: "dessert", veggie: "vegetable", murgh: "chicken", jhinga: "prawn", anda: "egg", chawal: "rice" };

const singular = (w: string) => (w.length > 4 && w.endsWith("ies") ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
export const tokenize = (s: string) => (s.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(singular).map((w) => SYNONYMS[w] ?? w);

/** Tolerates one typo in words of five letters or more, such as "panner" or "biriyani". */
function close(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
export function matches(tokens: string[], haystack: string): boolean {
  const words = tokenize(haystack);
  return tokens.every((t) => words.some((w) => close(t, w)));
}

const SPICY = /\b(spicy|spiciest|teekha|tikha|masaledar)\b/;
const MILD = /\b(not|less|non)[ -](too )?spicy\b|\bmild\b/;
/** Anything else ruled out, such as "no kiwi". Known foods and lists of them are read by `readStated`. */
const AVOID = /\b(?:no|without|avoid(?:ing)?)\s+([a-z]+(?:[ -]nuts?)?)|\b([a-z]+)[ -]free\b/g;
const PRICE = /\b(?:under|below|less than|within|upto|up to|max)\s*(?:₹|rs\.?|inr)?\s*(\d{2,5})\b(?!\s*min)/;
const TIME = /\b(?:in|within|under)\s+(\d{1,3})\s*min(?:ute)?s?\b/;

export interface ParsedQuery { tokens: string[]; diet?: Diet; minSpice?: number; maxSpice?: number; avoid: string[]; maxPrice?: number; maxEta?: number }

/** Clients often put the whole request in `query`, so limits written there become real filters. */
export function parseQuery(query: string): ParsedQuery {
  const stated = readStated(query);
  let q = stated.rest;
  const out: ParsedQuery = { tokens: [], avoid: [] };
  const take = (re: RegExp, use: (m: RegExpExecArray) => void) => {
    const m = re.exec(q);
    if (!m) return;
    use(m);
    q = q.replace(m[0], " ");
  };
  out.avoid = [...stated.allergies, ...stated.avoid, ...[...q.matchAll(AVOID)].map((m) => (m[1] ?? m[2])!)];
  q = q.replace(AVOID, " ");
  take(TIME, (m) => (out.maxEta = Number(m[1])));
  take(PRICE, (m) => (out.maxPrice = Number(m[1])));
  if (/\bjain\b/.test(q)) out.diet = "jain";
  else if (/\b(vegetarian|veg|vegan)\b/.test(q) && !/\bnon[ -]?veg/.test(q)) out.diet = "veg";
  take(MILD, () => (out.maxSpice = 2));
  take(SPICY, () => (out.minSpice = 3));
  out.tokens = tokenize(q).filter((t) => !FILLER.has(t) && !/^\d{3,}$/.test(t));
  return out;
}
