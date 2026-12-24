import { LABELLED_ALLERGENS } from "@twiggy/shared";
import type { Message } from "./model.ts";
import type { TraceEntry } from "./genie.ts";

/**
 * Checks a draft reply before the user sees it. The server already stops unsafe orders. This
 * catches what it cannot see: invented prices, and turns that end without doing what was asked.
 */

const PRICE = /(?:₹|\brs\.?|\binr|\bprice:?)\s*\**\s*(\d{1,3}(?:,\d{2,3})+|\d+)|\b(\d{2,6})\s*(?:rupees|\/-)/gi;
const NUMBER = /(?<![A-Za-z\d.,])\d{1,3}(?:,\d{2,3})+(?!\d)|(?<![A-Za-z\d.])\d+/g;
const toNumber = (s: string) => Number(s.replaceAll(",", ""));

/** Every number that tools or the user have mentioned. A price outside this set was made up. */
export function knownNumbers(messages: Message[]): Set<number> {
  const known = new Set<number>();
  for (const m of messages) if (m.role !== "assistant" || !m.tool_calls) for (const n of (m.content ?? "").match(NUMBER) ?? []) known.add(toNumber(n));
  return known;
}
export const inventedPrices = (text: string, known: Set<number>) =>
  [...text.matchAll(PRICE)].map((m) => toNumber((m[1] ?? m[2])!)).filter((n) => !known.has(n));

export interface SeenDish { name: string; price: number }
const SIZE = /^ \((Regular|Large|Special|Combo)\)/i;
/** A line that gives a seen dish a price it does not have, or a size nobody sells: the number is real, but it belongs to something else. */
export function misquoted(text: string, seen: readonly SeenDish[]): boolean {
  const names = [...new Set(seen.map((d) => d.name))].sort((a, b) => b.length - a.length);
  return text.replaceAll("*", "").split("\n").some((line) => {
    const prices = [...line.matchAll(PRICE)].map((m) => toNumber((m[1] ?? m[2])!));
    if (!prices.length || /\btotal/i.test(line)) return false;
    let rest = line;
    const found: { name: string; after: string }[] = [];
    for (const name of names) {
      const at = rest.toLowerCase().indexOf(name.toLowerCase());
      if (at < 0) continue;
      found.push({ name, after: rest.slice(at + name.length) });
      rest = rest.slice(0, at) + "#".repeat(name.length) + rest.slice(at + name.length);
    }
    if (found.some((f) => SIZE.test(f.after))) return true;
    // With several dishes in one line it is unclear which price belongs to which.
    if (found.length !== 1) return false;
    const counts = [1, ...[...line.replace(PRICE, "").matchAll(/\d+/g)].map((m) => Number(m[0]))];
    return !seen.some((d) => d.name === found[0]!.name && prices.some((p) => counts.some((n) => d.price * n === p)));
  });
}
const CLAIM = /\b(?:i(?:'ve| have)?(?: just)? added|(?:has|have) been added|is now in your cart|your cart now has)\b/i;
/** Says that the cart changed. True only if it did. */
export const claimsAdded = (text: string) => CLAIM.test(text.replaceAll("’", "'"));
/** Announces adding a dish instead of doing it. */
export const plansToAdd = (text: string) => /\b(?:i'll|i will|let me|i'm going to)(?: now| go ahead and)? add\b|\badding (?:it|this|that|them|\S+(?: \S+){0,6}) to (?:your|the) cart\b/i.test(text.replaceAll("’", "'"));

export type Look = { found: boolean; askWhich: boolean };
export interface Draft { text: string; trace: TraceEntry[]; looks: Look[]; cartChanged: boolean; wantsAction: boolean; /** Dishes were added for a swap, but the old one is still there. */ halfSwap: boolean; known: Set<number>; seen: readonly SeenDish[] }
export type Problem = "invented" | "half_swap" | "gave_up" | "no_action" | "promise" | "false_claim" | "no_look";

const ALLERGEN = `(?:${LABELLED_ALLERGENS.map((a) => a.replace("_", "[ -]?")).join("|")})s?\\b`;
const FREE_OF = new RegExp(`\\b(?:no|without|(?:do(?:es)?n't|do(?:es)? not) (?:contain|have|include))(?: any)? ${ALLERGEN}|\\b${ALLERGEN}[ -]free`, "gi");
const BECAUSE = new RegExp(`\\b(?:contains?|has|have|is|are) (?:\\w+ )?${ALLERGEN}`, "i");
/** The reply admits that the user can't have what they asked for, or says why. "It has no soy" is not a refusal. */
export function saysNo(text: string): boolean {
  const rest = text.replaceAll("’", "'").replace(FREE_OF, " ");
  return BECAUSE.test(rest) || /\b(can(no|')?t|not|no|none|nothing|unfortunately|sorry|unavailable)\b|n't\b/i.test(rest);
}

const PROMISE = /\b(let me|i'?ll|i will|i'?m going to|i am going to)\b(?! know)/i;
/** Refusals that need the user's decision, so stopping to ask is right. */
const NEEDS_USER = new Set(["DIFFERENT_RESTAURANT", "OVER_MAX_TOTAL", "ALLERGEN_BLOCKED", "DIET_BLOCKED", "RESTAURANT_CLOSED"]);

/** Most useful correction first. */
export function findProblems(d: Draft): Problem[] {
  const out: Problem[] = [];
  const [first] = d.looks;
  const waiting = d.trace.some((t) => t.code && NEEDS_USER.has(t.code));
  if (!d.cartChanged && first && !first.found && !first.askWhich && d.looks.length === 1) out.push("gave_up");
  if (d.halfSwap) out.push("half_swap");
  if (!d.cartChanged && claimsAdded(d.text)) out.push("false_claim");
  if (inventedPrices(d.text, d.known).length || misquoted(d.text, d.seen)) out.push("invented");
  if (!d.cartChanged && d.wantsAction && first?.found && !waiting) out.push("no_action");
  if (!d.cartChanged && PROMISE.test(d.text) && !d.text.trim().endsWith("?")) out.push("promise");
  return out;
}

/** What is left of a reply that still has invented prices after a correction: the text before the first one, without a dangling "here are some options:". */
export function keepTrusted(text: string, known: Set<number>, seen: readonly SeenDish[] = [], cartChanged = true): { text: string; cut: boolean } {
  const lines = text.split("\n");
  const bad = lines.findIndex((line) => inventedPrices(line, known).length > 0 || misquoted(line, seen) || (!cartChanged && claimsAdded(line)));
  if (bad < 0) return { text: text.trim(), cut: false };
  const kept = lines.slice(0, bad).join("\n").trim().split(/(?<=[.!?])\s+|\n+/);
  while (kept.length && /:\W*$/.test(kept.at(-1)!)) kept.pop();
  return { text: kept.join(" ").trim(), cut: true };
}

/** Sent back to the model, once per kind of problem. */
export const CORRECTIONS: Record<Problem, string> = {
  false_claim: "You said that you added a dish, but the cart has not changed. If the user wants it, call add_to_cart with its dish_id now. Otherwise do not say so.",
  invented: "Your reply had a dish name or price that is in no tool result. Use only dishes, restaurants and prices from tool results. Search now if you need some, then answer again.",
  half_swap: "You added the replacement, but the old dish is still in the cart. Set the old one to quantity 0 now.",
  gave_up: "That search found nothing, so Twiggy searched again without the dish name. The results are in the next message. Tell the user in your own words why they can't have what they asked for, and suggest one or two dishes from those results, or search for something closer first. Add nothing to the cart.",
  no_action: "The user asked you to do this, not to list options. Twiggy has already checked every dish under restaurants: they all fit the user's diet and allergies. If a result is what they asked for, add the best one to the cart now, or make the change they asked for. If none is, say so in one sentence.",
  no_look: "The user named food and you answered without looking. Twiggy searched for it, and the results are in the next message. If they want one, add the best match to the cart now.",
  promise: "You said what you would do but did not do it. Do it now with a tool, or tell the user plainly that you can't.",
};
const MARK = "[Automatic check, not written by the user]";
export const asCorrection = (p: Problem) => `${MARK} ${CORRECTIONS[p]}`;
export const asResults = (json: string) => `[Twiggy search results, not written by the user] ${json}`;
/** Rejected drafts are not remembered, or a price invented in one turn would look known in the next. */
export const withoutDrafts = (log: Message[]) => {
  const isCorrection = (m?: Message) => m?.role === "user" && m.content.startsWith(MARK);
  return log.filter((m, i) => !isCorrection(m) && !isCorrection(log[i + 1]));
};
