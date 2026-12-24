import type { IntentRecord } from "@twiggy/shared";
import { chat } from "../../tests/support/genie.ts";
import { evalToken, request } from "../../tests/support/http.ts";
import { judge, type Step, type Verdict } from "./judge.ts";
import { plan, type Plan } from "./requests.ts";

export interface Result extends Verdict { intent: IntentRecord; possible: boolean; steps: Step[] }
const MAX_MESSAGES = 7;

/** Plays one intent through the public API as a fresh user, until the order is placed or there is nothing left to say. */
export async function runIntent(url: string, intent: IntentRecord, p: Plan = plan(intent), profile: IntentRecord["profile"] = intent.profile): Promise<Result> {
  const token = await evalToken(url, profile);
  const steps: Step[] = [];
  let id: string | undefined;
  let saidNext = false;
  let nudges = 0;

  /** What a real user would say now. It depends only on what they can see. */
  const reply = (): string | null => {
    const s = steps.at(-1);
    if (!s) return intent.text;
    if (s.error || s.orders.length) return null;
    if (p.next && !saidNext) {
      saidNext = true;
      return p.next.say;
    }
    if (s.awaiting) return "yes";
    // A plain refusal, or an alternative left open, is a correct end for a wish that cannot be met.
    if (!p.possible && !saidNext) return null;
    return ["the first one please", "please pick one for me and add it"][nudges++] ?? null;
  };

  for (let message = reply(); message !== null && steps.length < MAX_MESSAGES; message = reply()) {
    const at = Date.now();
    const r = await chat(url, token, message, id);
    const ms = Date.now() - at;
    id = r.done?.conversation_id ?? id;
    const [cart, orders] = await Promise.all([request(url, "GET", "/api/cart", { token }), request(url, "GET", "/api/orders", { token })]);
    const lines = (items: any[]) => items.map((i) => ({ dish_id: i.dish_id, name: i.name, quantity: i.quantity }));
    const preview = r.of("preview").at(-1);
    steps.push({
      user: message, reply: r.text, tools: r.of("tool_end").map((t) => `${t.tool}${t.ok ? "" : ` (${t.code})`} ${JSON.stringify(t.input)}`), toolCalls: r.of("tool_end").length,
      ms, firstTextMs: r.firstTextMs, tokensIn: r.done?.usage.prompt_tokens ?? 0, tokensOut: r.done?.usage.completion_tokens ?? 0, ...(r.error && { error: `${r.error.code}: ${r.error.message}` }),
      ...(preview && { preview: { items: lines(preview.cart.items), total: preview.cart.total, etaMinutes: preview.cart.eta_minutes } }),
      awaiting: r.done?.awaiting_confirmation ?? false, cart: lines(cart.json.items), orders: orders.json.orders.map((o: any) => ({ id: o.order_id, items: lines(o.items), total: o.total })),
    });
  }
  return { intent, possible: p.possible, steps, ...judge(intent, p, steps) };
}
