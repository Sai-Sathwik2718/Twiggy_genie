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

export type Look = { found: boolean; askWhich: boolean };
export interface Draft { text: string; trace: TraceEntry[]; looks: Look[]; cartChanged: boolean; wantsAction: boolean; /** Dishes were added for a swap, but the old one is still there. */ halfSwap: boolean; known: Set<number> }
export type Problem = "invented" | "half_swap" | "gave_up" | "no_action" | "promise";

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
  if (inventedPrices(d.text, d.known).length) out.push("invented");
  if (!d.cartChanged && d.wantsAction && first?.found && !waiting) out.push("no_action");
  if (!d.cartChanged && PROMISE.test(d.text) && !d.text.trim().endsWith("?")) out.push("promise");
  return out;
}

/** What is left of a reply that still has invented prices after a correction: the text before the first one, without a dangling "here are some options:". */
export function keepTrusted(text: string, known: Set<number>): { text: string; cut: boolean } {
  const lines = text.split("\n");
  const bad = lines.findIndex((line) => inventedPrices(line, known).length > 0);
  if (bad < 0) return { text: text.trim(), cut: false };
  const kept = lines.slice(0, bad).join("\n").trim().split(/(?<=[.!?])\s+|\n+/);
  while (kept.length && /:\W*$/.test(kept.at(-1)!)) kept.pop();
  return { text: kept.join(" ").trim(), cut: true };
}

/** Sent back to the model, once per kind of problem. */
export const CORRECTIONS: Record<Problem, string> = {
  invented: "Your reply had prices that are in no tool result. Use only dishes, restaurants and prices from tool results. Search now if you need some, then answer again.",
  half_swap: "You added the replacement, but the old dish is still in the cart. Set the old one to quantity 0 now.",
  gave_up: "That search found nothing, so Twiggy searched again without the dish name. The results are in the next message. Tell the user in your own words why they can't have what they asked for, and suggest one or two dishes from those results, or search for something closer first. Add nothing to the cart.",
  no_action: "The user asked you to do this, not to list options. If a result is what they asked for, add the best one to the cart now, or make the change they asked for. If none is, say so in one sentence.",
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
