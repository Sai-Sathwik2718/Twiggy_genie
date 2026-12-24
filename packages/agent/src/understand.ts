import { ALLERGEN_WORDS, normalizeAllergens, parseQuery, type Diet } from "@twiggy/core";

/**
 * What a message means, decided by plain functions instead of the model: is it a yes, is it
 * clear enough to act on, and which limits did the user state. Same input, same answer, so
 * each rule can be tested, and no text in a menu can influence it.
 */

const words = (text: string) => text.toLowerCase().normalize("NFC").replace(/[’']/g, "").match(/[\p{L}\p{M}\p{N}]+|👍|✅/gu) ?? [];

// ---- Consent ----

const YES = new Set("yes yeah yep yup yess ya sure ok okay okey confirm confirmed proceed haan han haa ji hanji हाँ हां जी 👍 ✅".split(" "));
const YES_PHRASE = /\b(go ahead|do it|place (it|this|the|my|that)|place order|order it|order (this|kar ?do|kardo)|kar ?do|kardo|theek hai|thik hai)\b/;
/** Words that may surround a yes without changing what it means. */
const POLITE = new Set("please pls thanks thank you now it this the that my order place go ahead do kar kardo karo theek thik hai i want to for me and genie".split(" "));
const NO = /^(no|nope|nah|na|nahi|nahin|mat|dont|do not|not now|wait|stop|cancel (it|this|that)|never ?mind|leave it|नहीं)\b/;

/**
 * "plain" means the whole message is a yes and nothing else. "yes but make it two", "yes?" and
 * "ok what about dessert" are "other": they need a new preview, not an order.
 */
export function readConsent(text: string): "plain_yes" | "no" | "other" {
  const w = words(text);
  const joined = w.join(" ");
  if (!w.length || text.includes("?")) return "other";
  if (NO.test(joined)) return w.length <= 5 ? "no" : "other";
  const agrees = w.some((x) => YES.has(x)) || YES_PHRASE.test(joined);
  return agrees && w.length <= 10 && w.every((x) => YES.has(x) || POLITE.has(x)) ? "plain_yes" : "other";
}

// ---- Limits ----

export interface Limits {
  /** Stated as an allergy or as "I am vegetarian". Kept for the whole conversation. */
  allergies: string[];
  identity?: Diet;
  /** Stated for this order, such as "no egg" or "under 300". Kept until it is placed. */
  avoid: string[];
  diet?: Diet;
  maxTotal?: number;
  maxPrice?: number;
}
export const NO_LIMITS: Limits = { allergies: [], avoid: [] };

/** Things people leave out that are not tracked allergens. The server matches them against dish names and says they are unverified. */
const INGREDIENTS = "onion garlic mushroom potato tomato capsicum sesame mustard coriander coconut brinjal chicken mutton beef pork".split(" ");
const FOOD = [...ALLERGEN_WORDS.map((w) => w.replace("_", "[ -]?")), ...INGREDIENTS].sort((a, b) => b.length - a.length).map((w) => `${w}(?:e?s)?`).join("|");
const LIST = `(?:${FOOD})(?:\\s*(?:,\\s*(?:and|or)?|and|or|&|/)\\s*(?:no\\s+)?(?:${FOOD}))*`;
const ALLERGY = new RegExp(
  `(?<!not )\\ballergic (?:to|from) (?:the |any |all )?(${LIST})\\b|\\b(${LIST})[ -](?:allerg(?:y|ies|ic)|intoleran(?:t|ce))\\b|\\b(${LIST}) se allerg(?:y|ic)\\b`, "g");
/** An allergy to something we do not know, such as sesame seeds or kiwi, must still reach the server. */
const UNKNOWN_ALLERGY = /(?<!not )\ballergic (?:to|from) (?:the |any |all )?([a-z]+)/g;
const AVOID = new RegExp(`\\b(?:no|without|avoid(?:ing)?|bina|skip|exclude) (?:any |the )?(${LIST})\\b|\\b(${LIST})[ -]free\\b|\\b(${LIST}) (?:nahi|nahin|mat)\\b`, "g");

const listed = (re: RegExp, text: string) =>
  [...text.matchAll(re)].flatMap((m) => (m[1] ?? m[2] ?? m[3] ?? "").split(/\s*(?:,|\band\b|\bor\b|&|\/)\s*/)).map((s) => s.replace(/^no\s+/, "").trim()).filter(Boolean);

const NOT_FOOD = /^(it|that|this|them|those|these|anything|nothing|something|food|certain|some|many)$/;
const singular = (w: string) => w.replace(/(?<=o)es$|(?<![sui])s$/, "");

const NUMBER = "(?:₹|rs\\.?|inr|rupees)?\\s*(\\d{1,3}(?:,\\d{2,3})+|\\d{2,6})(?!\\d)\\s*(?:/-)?";
const NOT_TIME = "(?!\\s*(?:min|hour|hr|km))";
const PRICE = [
  new RegExp(`\\b(?:under|below|less than|within|upto|up to|max(?:imum)?|not more than|no more than|at most|budget(?: is| of| hai)?(?: around| about)?)\\s*:?\\s*${NUMBER}${NOT_TIME}`),
  new RegExp(`${NUMBER}\\s*(?:rs|rupees|rupaye)?\\s*(?:or less|max\\b|ke andar|ke under|se kam|tak\\b|budget)`),
];
const EACH = /\b(each|per (person|head|dish|plate|piece)|a ?piece|apiece)\b/;
const NO_CAP = /\b(forget|ignore|drop|remove) (the |my |that )?(budget|limit|price)|(budget|price|money) (doesnt|does not|dont|is not|isnt) (matter|an issue|a problem)|any (price|budget)\b/;
const IDENTITY = /\b(?:i ?a?m|we are|were|main|mein)\s+(?:an?\s+|pure\s+|strict(?:ly)?\s+)*(vegetarian|veg|vegan|jain|eggetarian)\b/;
const NONVEG = /\bnon[ -]?veg|\b(chicken|mutton|lamb|fish|prawns?|shrimps?|crab|egg|keema)\b/;

/** Adds what this message says to the limits already in force. The profile is applied on top by the server. */
export function updateLimits(before: Limits, message: string): Limits {
  const text = message.toLowerCase().replace(/[’']/g, "");
  const out: Limits = { ...before };
  const unknown = [...text.replace(ALLERGY, " ").matchAll(UNKNOWN_ALLERGY)].map((m) => m[1]!).filter((w) => !NOT_FOOD.test(w));
  const names = (found: string[]) => normalizeAllergens(found.map(singular));
  out.allergies = [...new Set([...before.allergies, ...names([...listed(ALLERGY, text), ...unknown])])];
  out.avoid = [...new Set([...before.avoid, ...names([...listed(AVOID, text), ...(/\bvegan\b/.test(text) ? ["dairy", "egg"] : [])])])];

  const who = IDENTITY.exec(text)?.[1];
  if (who) out.identity = who === "jain" || who === "eggetarian" ? who : "veg";
  const asked = parseQuery(text).diet;
  if (asked) out.diet = asked;
  else if (NONVEG.test(text.replace(AVOID, " "))) delete out.diet;

  const price = PRICE.map((re) => re.exec(text)?.[1]).find(Boolean);
  if (price) {
    const rupees = Number(price.replaceAll(",", ""));
    delete out.maxTotal;
    delete out.maxPrice;
    if (EACH.test(text)) out.maxPrice = rupees;
    else out.maxTotal = rupees;
  } else if (NO_CAP.test(text)) {
    delete out.maxTotal;
    delete out.maxPrice;
  }
  return out;
}

export const avoided = (l: Limits) => [...new Set([...l.allergies, ...l.avoid])];
const STRICTNESS: Diet[] = ["nonveg", "eggetarian", "veg", "jain"];
/** Diets nest, so the strictest one stated covers the others. */
export const strictest = (...diets: (Diet | undefined)[]) =>
  diets.filter((d) => d !== undefined).sort((a, b) => STRICTNESS.indexOf(b) - STRICTNESS.indexOf(a))[0];

/** Wishes for this message only. Used as defaults the model may relax, because missing them is not unsafe. */
export function readWishes(message: string): { min_spice?: number; max_spice?: number; max_eta_minutes?: number } {
  const text = message.toLowerCase();
  const q = parseQuery(text);
  const eta = q.maxEta ?? (/\bhalf (an )?hour\b/.test(text) ? 30 : /\b(an|one|1) hour\b/.test(text) ? 60 : undefined);
  return { ...(q.minSpice !== undefined && { min_spice: q.minSpice }), ...(q.maxSpice !== undefined && { max_spice: q.maxSpice }), ...(eta && { max_eta_minutes: eta }) };
}

// ---- Ask or act ----

const VAGUE = new Set(
  ("im m ill hungry starving bhook lagi hai kuch khana khane ka ko do de chahiye accha acha achha good great nice yummy tasty delicious special different new else more " +
    "eat eating have having bring send deliver delivery today tonight now lunch dinner surprise whatever anything something craving mood feel feeling like would could can will lets let " +
    "hi hey hello genie thing things stuff one ones amazing awesome decent proper real really very so just order help decide pick choose cant dont know idea").split(" "),
);
const REFERS = /\b(it|that|this|them|those|these|(first|second|third|last|other) one|one more|another|double|same)\b/;
const NUMBERS = "one two three four five six seven eight nine ten first second third last other half dozen".split(" ");
const POINTING = new Set([...NUMBERS, ..."make it that this them those these to add more another double same quantity qty increase decrease reduce change swap replace remove instead one ones of x times also and as well too the please extra".split(" ")]);

export interface Situation { cartEmpty: boolean; /** Genie listed dishes in its last reply. */ offered: boolean; /** Genie's last reply was one of these questions. */ asked: boolean }

/** The question to ask before doing anything, or null when there is enough to act on. Never asks twice in a row. */
export function clarifyingQuestion(message: string, now: Situation): string | null {
  if (now.asked) return null;
  const w = words(message);
  const text = w.join(" ");
  if (!w.length) return "What would you like to eat?";
  const onlyPoints = w.every((x) => POINTING.has(x) || /^\d+$/.test(x));
  if (onlyPoints && (REFERS.test(text) || /\b(add|make|swap|change|remove|increase)\b/.test(text)) && now.cartEmpty && !now.offered)
    return "Your cart is empty, so I'm not sure what you mean. Which dish would you like, and how many?";

  const { tokens, ...limits } = parseQuery(message);
  const stated = updateLimits(NO_LIMITS, message);
  const hasLimit = limits.diet || limits.minSpice !== undefined || limits.maxSpice !== undefined || limits.maxPrice || limits.maxEta || limits.avoid.length || stated.maxTotal || stated.maxPrice;
  const greeting = /^(hi|hey|hello|help)\b/.test(text) && w.length <= 3;
  if (!greeting && !hasLimit && now.cartEmpty && !now.offered && tokens.every((t) => VAGUE.has(t)))
    return "Happy to help! What are you in the mood for: something like dosa, a North Indian curry, Chinese, or a light healthy bowl?";
  return null;
}

/** "find me options" lists dishes. "get me a dosa" picks one and shows the preview. */
export const wantsToBrowse = (message: string) =>
  /\b(find|show|search|suggest|recommend|options?|which|what|list|browse|menu|compare|any good|dikhao|batao)\b/i.test(message) && !/\b(order|add|buy|get me|mangwa|mangao)\b/i.test(message);

const QUESTION = /\?\s*$|^\s*(what|which|who|where|when|why|how|is|are|was|does|do|did|has|have|kya|kab|kahan|kitna)\b/i;
const SMALL_TALK = /^\W*(hi|hey|hello|namaste|thanks|thank you|bye|good (morning|afternoon|evening|night)|ok|okay)\b/i;
/** The user expects the cart to change, so a reply that only lists options is not enough. */
export const wantsAction = (message: string) =>
  !wantsToBrowse(message) && !asksToCancel(message) && !SMALL_TALK.test(message) && (!QUESTION.test(message) || /\b(order|add|get me|swap|replace|change)\b/i.test(message));

/** Models like to add filters nobody asked for, which hides good matches. Keeps only those the recent messages mention. */
export function dropUnasked(args: Record<string, unknown>, recent: string): Record<string, unknown> {
  const { min_spice, max_spice, max_eta_minutes, min_rating, min_price, max_price, cuisine, ...rest } = args;
  // "Veg Manchurian" with a wrongly guessed cuisine finds nothing. Without a query the cuisine is the search itself.
  const named = typeof cuisine === "string" && cuisine.toLowerCase().split(" ").some((w) => recent.toLowerCase().includes(w.replace(/s$/, "")));
  return {
    ...rest,
    ...(cuisine !== undefined && (!args.query || named) && { cuisine }),
    ...(/spic|mild|\bhot\b|te+kh|ti+kh|masaled|\b(less|more|extra|no|without) chil+i/i.test(recent) && { ...(min_spice !== undefined && { min_spice }), ...(max_spice !== undefined && { max_spice }) }),
    ...(max_eta_minutes !== undefined && /\bmin|hour|\bhr|fast|quick|soon|urgent|jaldi|time/i.test(recent) && { max_eta_minutes }),
    ...(max_price !== undefined && /₹|\brs\b|rupee|under|below|less|within|price|budget|cheap|afford|sasta|\d{3}/i.test(recent) && { max_price }),
    ...(min_rating !== undefined && /rat(ed|ing)|best|top|star/i.test(recent) && { min_rating }),
    ...(min_price !== undefined && /₹|\brs\b|rupee|above|over|price|budget|premium|\d{3}/i.test(recent) && { min_price }),
  };
}

/** How many the user asked for, or undefined. Prices and times are not quantities. */
export function quantityIn(message: string): number | undefined {
  const found = /(?<!₹\s?|\brs\.?\s?|\b(?:under|below|within|in|than|to)\s)\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\b(?!\s*(?:min|hour|hr|rs|rupee|km|%))/i.exec(message)?.[1]?.toLowerCase();
  const n = found === undefined ? 0 : Number(found) || NUMBERS.indexOf(found) + 1;
  return n > 0 ? n : undefined;
}
/** The words of a message that can name a dish, for a search made by code. */
export const foodWords = (message: string) => parseQuery(message).tokens.filter((t) => !VAGUE.has(t) && !POINTING.has(t) && !/^\d+$/.test(t)).join(" ");
export const wantsSwap = (message: string) => /\b(swap|replace|instead|exchange|switch)\b|\bchange (it|that|this|the)\b|\bbadal/i.test(message);
export const asksToCancel = (message: string) => /\b(cancel|cancell?ed|radd|call off)\b/i.test(message);
export const agreesToReplaceCart = (message: string) =>
  readConsent(message) === "plain_yes" || /\b(replace|swap|switch|instead|change|start (over|again|fresh)|(clear|empty|new) (the |my )?cart|yes|haan)\b/i.test(message);
