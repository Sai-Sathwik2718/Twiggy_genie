import type { OrderPreview } from "@twiggy/core";
import { asCorrection, asResults, claimsAdded, findProblems, inventedPrices, keepTrusted, plansToAdd, knownNumbers, misquoted, saysNo, withoutDrafts, type Look, type Problem } from "./check.ts";
import { cardsFor, dishesIn, type DishCard } from "./cards.ts";
import { ModelError, type ChatModel, type Message, type ToolCall, type Usage } from "./model.ts";
import { systemPrompt, type Profile } from "./prompt.ts";
import { GAVE_UP, MODEL_DOWN, NO_ALTERNATIVE, previewNotes, sayNotOrdered, sayPlaced, sayPreview, saySecondQuestion, shortenPreview, withoutPreviewCopy } from "./say.ts";
import { resultForModel, summarize, toolsForModel, type ToolResult, type Twiggy } from "./twiggy.ts";
import {
  agreesToReplaceCart, asksToCancel, avoided, clarifyingQuestion, dropUnasked, foodWords, languageOf, quantityIn, NO_LIMITS, readConsent, readWishes, strictest, updateLimits, wantsAction, wantsSwap, wantsToBrowse, type Limits,
} from "./understand.ts";

export interface TraceEntry { id: string; tool: string; input: Record<string, unknown>; ok: boolean; summary: string; code?: string; ms: number }
/** A preview as the browser gets it: without the confirmation id. */
export type ShownPreview = Pick<OrderPreview, "cart" | "delivery_address" | "requires_second_confirmation" | "expires_at"> & { notes: string[] };
export interface Turn {
  user: string; reply: string; trace: TraceEntry[];
  /** Dishes the reply recommends. */ cards?: DishCard[];
  /** What the reply asked the user to confirm, without the confirmation id. */ preview?: ShownPreview;
  order_id?: string;
  /** What the model said and saw. Never sent to the browser. */ log: Message[];
}
export interface State {
  /** The confirmation behind the question Genie asked last. Any reply but a plain yes discards it. */
  pending: { confirmationId: string } | null;
  limits: Limits;
  /** The last reply was a clarifying question. */
  asked: boolean;
  /** The last reply was based on dishes the user can point to. */
  offered: boolean;
}
export interface Conversation { state: State; turns: Turn[] }
export const newConversation = (): Conversation => ({ state: { pending: null, limits: NO_LIMITS, asked: false, offered: false }, turns: [] });

export type GenieEvent =
  | { type: "text"; data: { delta: string } }
  | { type: "tool_start"; data: { id: string; tool: string; input: Record<string, unknown> } }
  | { type: "tool_end"; data: TraceEntry }
  | { type: "cart"; data: unknown }
  | { type: "cards"; data: DishCard[] }
  | { type: "preview"; data: ShownPreview }
  | { type: "order"; data: unknown };
export interface TurnStats { llm_calls: number; tool_calls: number; ms: number; usage: Usage }
export interface TurnInput {
  message: string; conversation: Conversation; user: Profile; model: ChatModel; twiggy: Twiggy; emit: (e: GenieEvent) => void; signal?: AbortSignal;
}

const MAX_ROUNDS = 8;
const MAX_CALLS = 16;
const QUESTION = /\?\W*$/;
const CLAIMS_ORDERED = /\benjoy your (meal|food|order)|\border (has been |is |was |is now )?(placed|confirmed)\b|\b(placed|confirmed) (your|the) order\b/i;
/** Questions that the preview already asks. Two questions with one "yes" would be ambiguous. */
const CHECKOUT_QUESTION = /order|place|confirm|check ?out|proceed|anything else|something else|budget|different (dish|option|one)|adjust|what you want|is (this|that|it) (ok|okay|right|correct|fine)|go ahead|look(s)? good|sound(s)? good|happy with/i;

/** Runs one user message to a finished reply and returns the updated conversation. */
export async function runTurn(input: TurnInput): Promise<{ conversation: Conversation; stats: TurnStats }> {
  const turn = new TurnRun(input);
  const reply = await turn.run();
  const { state } = turn;
  if (turn.cards.length) input.emit({ type: "cards", data: turn.cards });
  const done: Turn = { user: input.message, reply, trace: turn.trace, ...(turn.cards.length && { cards: turn.cards }), ...(turn.shownPreview !== undefined && { preview: turn.shownPreview }), ...(turn.orderId && { order_id: turn.orderId }), log: withoutDrafts(turn.log) };
  return { conversation: { state, turns: [...input.conversation.turns, done].slice(-40) }, stats: turn.stats() };
}

class TurnRun {
  readonly trace: TraceEntry[] = [];
  readonly log: Message[] = [];
  cards: DishCard[] = [];
  shownPreview: ShownPreview | undefined;
  orderId: string | undefined;
  /** Dishes seen in results and earlier lists. What a reply says about one of them can be checked. */
  private readonly dishes: DishCard[] = [];
  readonly state: State;
  private readonly t: TurnInput;
  private readonly started = Date.now();
  private readonly usage: Usage = { prompt_tokens: 0, completion_tokens: 0 };
  private llmCalls = 0;
  private said = "";
  private cartChanged = false;
  private readonly added = new Set<string>();
  /** Searches and menus read this turn, in order. */
  private readonly looks: Look[] = [];
  private readonly wantsAction: boolean;
  private swap: boolean;
  /** The old dish of a swap is out of the cart. */
  private removed = false;
  private cartRestaurant: string | undefined;
  private cartDishes = 0;
  /** What to tell the user when their own wish was not found, unless the reply says it. */
  private missing = "";

  constructor(input: TurnInput) {
    this.t = input;
    this.wantsAction = wantsAction(input.message);
    this.swap = wantsSwap(input.message);
    // The confirmation is dropped here and only the plain-yes path below may use it.
    this.state = { ...input.conversation.state, limits: updateLimits(input.conversation.state.limits, input.message), pending: null, asked: false, offered: false };
  }
  stats = (): TurnStats => ({ llm_calls: this.llmCalls, tool_calls: this.trace.length, ms: Date.now() - this.started, usage: this.usage });

  private say(text: string) {
    if (!text) return;
    this.said += text;
    this.t.emit({ type: "text", data: { delta: text } });
  }
  private sayBlock(text: string) {
    this.say(this.said.trim() ? `\n\n${text}` : text);
  }

  private async call(tool: string, input: Record<string, unknown>, id = `code_${this.trace.length}`): Promise<ToolResult> {
    const at = Date.now();
    const { confirmation_id: _secret, ...shown } = input;
    this.t.emit({ type: "tool_start", data: { id, tool, input: shown } });
    let result: ToolResult;
    try {
      result = await this.t.twiggy.call(tool, input);
    } catch (err) {
      this.t.signal?.throwIfAborted();
      console.error(`genie: ${tool} failed:`, err);
      result = { ok: false, error: { code: "UNREACHABLE", message: "Twiggy did not answer. Check the cart before trying again." } };
    }
    this.dishes.push(...dishesIn(tool, result));
    if (tool === "track_order" && result.ok) this.orderId = result.data.order_id;
    this.record({ id, tool, input: shown, ok: result.ok, summary: summarize(tool, result), ...(!result.ok && { code: result.error.code }), ms: Date.now() - at });
    return result;
  }
  private record(entry: TraceEntry) {
    this.trace.push(entry);
    this.t.emit({ type: "tool_end", data: entry });
  }

  async run(): Promise<string> {
    const { message, conversation, twiggy, user } = this.t;
    const before = conversation.state;
    const consent = readConsent(message);

    if (before.pending && consent === "plain_yes") {
      await this.order(before.pending.confirmationId);
      return this.said;
    }
    if (before.pending && consent === "no") {
      this.say(sayNotOrdered());
      return this.said;
    }

    const cart = await twiggy.call("view_cart", {});
    if (!cart.ok) throw new Error(`view_cart failed: ${cart.error.message}`);
    this.cartRestaurant = cart.data.restaurant?.name;
    this.cartDishes = cart.data.items.length;
    // "Get me a dosa instead" after nothing was added is a plain request.
    if (!cart.data.items.length) this.swap = false;
    const offered = conversation.turns.findLast((x) => x.cards)?.cards ?? [];
    this.dishes.push(...conversation.turns.flatMap((x) => x.cards ?? []));
    const question = clarifyingQuestion(message, { cartEmpty: !cart.data.items.length, offered: before.offered, asked: before.asked });
    if (question) {
      this.state.asked = true;
      this.say(question);
      return this.said;
    }

    const system = systemPrompt(user, this.state.limits, cart.data.items.length ? resultForModel("view_cart", cart) : "empty", { browse: wantsToBrowse(message), act: this.wantsAction, asked: before.asked, offered, language: languageOf(message) });
    try {
      await this.think(system);
    } catch (err) {
      this.t.signal?.throwIfAborted();
      if (!(err instanceof ModelError)) throw err;
      console.error("genie: model failed:", err.message);
      this.sayBlock(MODEL_DOWN);
    }
    return this.said;
  }

  /** The only place that calls place_order. Reached only by a plain yes to the preview in Genie's previous reply. */
  private async order(confirmationId: string) {
    const r = await this.call("place_order", { confirmation_id: confirmationId });
    if (r.ok) {
      const { allergies, identity } = this.state.limits;
      this.state.limits = { allergies, identity, avoid: [] };
      this.orderId = r.data.order_id;
      this.t.emit({ type: "order", data: r.data });
      return this.say(sayPlaced(r.data));
    }
    if (r.error.code === "SECOND_CONFIRMATION_REQUIRED") {
      this.state.pending = { confirmationId: String(r.error.confirmation_id) };
      return this.say(saySecondQuestion(r.error));
    }
    if (r.error.code === "CART_CHANGED" || r.error.code === "CONFIRMATION_EXPIRED") {
      this.say(r.error.code === "CART_CHANGED" ? "Something in your cart changed after I showed it to you, so I haven't ordered it." : "That preview is no longer valid, so I haven't ordered it.");
      const again = await this.preview();
      if (!again.ok) this.sayBlock(again.error.code === "CART_EMPTY" ? "Your cart is empty now." : `I can't check this cart out: ${again.error.message}`);
      return;
    }
    this.say(`I couldn't place the order: ${r.error.message}`);
  }

  /** Shows the preview and asks for the yes. Returns the refusal when the cart cannot be ordered. */
  private async preview(id?: string): Promise<ToolResult> {
    const { limits } = this.state;
    const avoid = avoided(limits);
    const diet = strictest(limits.identity, limits.diet);
    const r = await this.call("preview_order", { ...(avoid.length && { avoid_allergens: avoid }), ...(diet && { diet }), ...(limits.maxTotal && { max_total: limits.maxTotal }) }, id);
    if (!r.ok) return r;
    const { confirmation_id, cart, delivery_address, requires_second_confirmation, expires_at } = r.data;
    this.state.pending = { confirmationId: confirmation_id };
    const notes = previewNotes(r.data, strictest(this.t.user.diet, diet)!, [...new Set([...this.t.user.allergens, ...avoid])]);
    const shown = { cart, delivery_address, requires_second_confirmation, expires_at, notes };
    this.shownPreview = shown;
    this.t.emit({ type: "preview", data: shown });
    this.sayBlock(sayPreview(r.data, notes));
    return r;
  }

  private history(): Message[] {
    const turns = this.t.conversation.turns.slice(-12);
    // Tool results are long. Only the last two turns keep them, which is enough for "the second one".
    return turns.flatMap((x, i): Message[] => [{ role: "user", content: x.user }, ...(i >= turns.length - 2 ? x.log : []), { role: "assistant", content: shortenPreview(x.reply) }]);
  }

  private async think(system: string) {
    const { message, model, twiggy, signal } = this.t;
    const tools = toolsForModel(twiggy.tools);
    const base: Message[] = [{ role: "system", content: system }, ...this.history(), { role: "user", content: message }];
    const known = knownNumbers([...base, ...this.log]);
    const corrected = new Set<Problem>();

    for (let round = 0; round < MAX_ROUNDS; round++) {
      signal?.throwIfAborted();
      // These replies may still be corrected or followed by the preview, so they are shown only when finished.
      const hold = this.cartChanged || (this.wantsAction && (this.looks.length > 0 || foodWords(message) !== ""));
      let shown = 0;
      let text = "";
      const show = (upTo: number) => {
        const part = text.slice(shown, upTo);
        // A line with a made-up price or a false "I added it" is never shown, and neither is anything after it.
        if (hold || !part || inventedPrices(part, known).length || misquoted(part, this.dishes) || claimsAdded(part)) return;
        if (shown === 0 && this.said) this.say("\n\n");
        this.say(part);
        shown = upTo;
      };
      this.llmCalls++;
      const reply = await model.chat({
        messages: [...base, ...this.log], tools, signal,
        onText: (d) => {
          text += d;
          // Whole lines only, and a heading waits until the line below it has been checked.
          const lines = /^[^]*\n/.exec(text)?.[0].replace(/[^\n]*:\W*$/, "") ?? "";
          if (lines.length > shown) show(lines.length);
        },
      });
      this.usage.prompt_tokens += reply.usage.prompt_tokens;
      this.usage.completion_tokens += reply.usage.completion_tokens;

      if (!reply.toolCalls.length) {
        if (!this.cartChanged && this.wantsAction && (claimsAdded(text) || plansToAdd(text))) await this.makeTrue(text);
        const empty = !text.trim() && !this.cartChanged;
        const found = findProblems({ text, trace: this.trace, looks: this.looks, cartChanged: this.cartChanged, wantsAction: this.wantsAction, halfSwap: this.swap && this.added.size > 0 && !this.removed, known, seen: this.dishes });
        if (!found.length && !this.trace.length && this.wantsAction && !corrected.has("no_look") && foodWords(message)) {
          corrected.add("no_look");
          const results = await this.searchIfSold(foodWords(message));
          if (results) {
            this.log.push({ role: "assistant", content: text || "(no reply)" }, { role: "user", content: asCorrection("no_look") }, { role: "user", content: asResults(results) });
            for (const n of knownNumbers(this.log)) known.add(n);
            continue;
          }
        }
        const problem = (empty && !found.length ? (["promise"] as const) : found).find((p) => !corrected.has(p));
        if (problem && round < MAX_ROUNDS - 1) {
          corrected.add(problem);
          this.log.push({ role: "assistant", content: text || "(no reply)" }, { role: "user", content: asCorrection(problem) });
          if (problem === "gave_up" || (problem === "promise" && !this.looks.length)) {
            const seen: Message = { role: "user", content: asResults(problem === "gave_up" ? await this.searchWider() : await this.searchFor(foodWords(message))) };
            this.log.push(seen);
            for (const n of knownNumbers([seen])) known.add(n);
          }
          continue;
        }
        const rest = keepTrusted(this.unsaid(text.slice(shown)), known, this.dishes, this.cartChanged);
        return this.finish(rest.cut && !this.cartChanged ? `${rest.text} ${NO_ALTERNATIVE}`.trim() : rest.text, text, shown > 0);
      }
      show(text.length);
      this.log.push({ role: "assistant", content: reply.text || null, tool_calls: reply.toolCalls });
      for (const [i, call] of reply.toolCalls.entries()) {
        const result = this.trace.length >= MAX_CALLS ? refusal("TOO_MANY_CALLS", "Too many tool calls. Answer the user with what you have.") : await this.modelCall(call);
        const seen: Message = { role: "tool", tool_call_id: call.id, content: resultForModel(call.function.name, result) };
        this.log.push(seen);
        for (const n of knownNumbers([seen])) known.add(n);
        if (call.function.name === "preview_order" && result.ok) {
          // The turn ends with the question to the user, whatever else the model asked for.
          for (const rest of reply.toolCalls.slice(i + 1)) this.log.push({ role: "tool", tool_call_id: rest.id, content: resultForModel(rest.function.name, refusal("SKIPPED", "Not run: the preview was shown first.")) });
          return;
        }
      }
    }
    if (this.cartChanged) await this.finish("", "");
    else this.sayBlock(GAVE_UP);
  }

  /** `unsaid` is the checked part of the reply that has not been shown yet. */
  private async finish(unsaid: string, whole: string, continues = false) {
    this.state.offered = this.looks.some((l) => l.found);
    if (!this.cartChanged) {
      const missing = saysNo(whole) ? "" : this.missing;
      if (missing && !continues) this.sayBlock(missing);
      if (unsaid && continues) this.say(unsaid);
      else if (unsaid) this.sayBlock(unsaid);
      if (missing && continues) this.sayBlock(missing);
      if (!this.said.trim()) this.say(GAVE_UP);
      this.cards = cardsFor(this.said, this.dishes);
      const readAnOrder = this.trace.some((x) => x.ok && (x.tool === "track_order" || x.tool === "cancel_order"));
      if (CLAIMS_ORDERED.test(whole) && !readAnOrder) this.sayBlock("To be clear, nothing has been ordered yet.");
      return;
    }
    const sentences = withoutPreviewCopy(unsaid).split(/(?<=[.!?…])\s+|\n+/);
    // The model needs an answer first, so no order question is asked and no confirmation is created.
    if (sentences.some((s) => QUESTION.test(s) && !CHECKOUT_QUESTION.test(s))) return this.sayBlock(unsaid);
    const words = sentences.filter((s) => !QUESTION.test(s) && !CLAIMS_ORDERED.test(s)).join(" ").trim();
    if (words) this.sayBlock(words);
    const r = await this.preview();
    if (r.ok) this.state.offered = false;
    else if (r.error.code !== "CART_EMPTY") this.sayBlock(`I can't check this cart out: ${r.error.message}`);
    else if (!this.said.trim()) this.say("Done. Your cart is empty now.");
  }

  /** Adds the diet and allergens the user stated to whatever the model sent. */
  private withLimits(args: Record<string, unknown>) {
    const { limits } = this.state;
    const avoid = [...new Set([...(Array.isArray(args.avoid_allergens) ? args.avoid_allergens : []), ...avoided(limits)])];
    const diet = strictest(limits.identity, limits.diet, args.diet as Limits["diet"]);
    return { ...args, ...(avoid.length && { avoid_allergens: avoid }), ...(diet && { diet }) };
  }
  private searchLimits(args: Record<string, unknown>) {
    const { limits } = this.state;
    const { message, conversation } = this.t;
    const recent = [...conversation.turns.slice(-2).map((x) => x.user), message].join(" ");
    const asked = dropUnasked(args, recent);
    const cap = Math.min(...[limits.maxTotal, limits.maxPrice, asked.max_price].filter((n) => typeof n === "number"));
    return { ...readWishes(message), ...asked, ...(Number.isFinite(cap) && { max_price: cap }) };
  }
  /** Leaves out lines the user has already read, which a corrected draft often repeats. */
  private unsaid = (text: string) => text.split("\n").filter((l) => l.trim().length < 20 || !this.said.includes(l.trim())).join("\n");

  /**
   * The model says it added a dish, or will, but never called the tool. When it named exactly one dish it had
   * seen, code adds it, under the same checks as any other call. The user still has to say yes.
   */
  private async makeTrue(text: string) {
    const claim = text.split(/\n|(?<=[.!?])\s+(?=[A-Z])/).filter((s) => claimsAdded(s) || plansToAdd(s)).join(" ");
    // "I found X. Adding it to your cart": the name is in the sentence before.
    const inClaim = cardsFor(claim, this.dishes);
    const [dish, ...others] = claim && !inClaim.length ? cardsFor(text, this.dishes) : inClaim;
    if (!dish || others.length) return;
    const quantity = Number(/\b(\d{1,2})\s*(?:x|×|portions?|plates?|pieces?|servings?)\b/i.exec(claim)?.[1] ?? quantityIn(this.t.message) ?? 1);
    await this.modelCall({ id: `code_${this.trace.length}`, type: "function", function: { name: "add_to_cart", arguments: JSON.stringify({ dish_id: dish.dish_id, quantity }) } });
  }
  private async searchFor(query: string): Promise<string> {
    const r = await this.call("search_restaurants", this.searchLimits(this.withLimits(query ? { query } : {})));
    if (r.ok) this.looks.push({ found: r.data.restaurants.length > 0, askWhich: false });
    return resultForModel("search_restaurants", r);
  }
  /** For a message that names food. Null when Twiggy sells nothing by that name anywhere, because then it may not be about food. */
  private async searchIfSold(query: string): Promise<string | null> {
    const args = this.searchLimits(this.withLimits({ query }));
    const r = await this.call("search_restaurants", args);
    if (!r.ok || (!r.data.restaurants.length && !r.data.blocked_examples.length && !r.data.notes.some((n: string) => n.includes(" sells ")))) return null;
    this.noteSearch(r, args);
    return resultForModel("search_restaurants", r);
  }
  /** Remembers a search for what the user asked for, and whether it found anything. */
  private noteSearch(r: ToolResult & { ok: true }, args: Record<string, unknown>) {
    const found = r.data.restaurants.length > 0;
    const askWhich = r.data.notes.some((n: string) => n.includes("which one they meant"));
    this.looks.push({ found, askWhich });
    const wish = args.query ?? args.cuisine;
    if (!wish) return;
    const [example] = r.data.blocked_examples;
    this.missing = found || askWhich ? "" : `Nothing in ${r.data.applied_filters.city} matches "${wish}" and fits you.${example ? ` For example, ${example.name}: ${example.reason}.` : ""}`;
  }
  /** After an empty search: anything that fits the user, or for a swap, anything from the same restaurant. */
  private async searchWider(): Promise<string> {
    return this.searchFor((this.swap && this.cartRestaurant) || "");
  }

  /** Applies the user's stated limits and this module's own rules to a call the model asked for. */
  private async modelCall(call: ToolCall): Promise<ToolResult> {
    const { name } = call.function;
    const refuse = (code: string, message: string, input: Record<string, unknown> = {}) => {
      this.record({ id: call.id, tool: name, input, ok: false, summary: message, code, ms: 0 });
      return refusal(code, message);
    };
    if (name === "place_order" || !this.t.twiggy.tools.some((x) => x.name === name)) return refuse("UNKNOWN_TOOL", `There is no tool "${name}".`);
    let args: Record<string, unknown>;
    try {
      args = JSON.parse(call.function.arguments || "{}");
      if (typeof args !== "object" || args === null || Array.isArray(args)) throw new Error("not an object");
    } catch {
      return refuse("INVALID_ARGUMENTS", "The arguments must be one JSON object.");
    }
    for (const [k, v] of Object.entries(args)) if (v === null || v === "") delete args[k];
    if (name === "preview_order") return this.preview(call.id);

    const { message } = this.t;
    const { limits } = this.state;
    if (name === "search_restaurants" || name === "get_menu" || name === "add_to_cart") {
      args = this.withLimits(args);
    }
    if (name === "search_restaurants") args = this.searchLimits(args);
    if (name === "add_to_cart") {
      // During a swap both dishes are in the cart for a moment. The preview still warns about the limit.
      if (limits.maxTotal && !this.swap) args.max_total = limits.maxTotal;
      if (args.replace_cart && !agreesToReplaceCart(message)) delete args.replace_cart; // the server then answers DIFFERENT_RESTAURANT, which tells the model to ask
      const key = `${args.dish_id}|${args.quantity ?? 1}`;
      if (this.added.has(key)) return refuse("ALREADY_ADDED", "You already added this in this turn. To change the quantity, use update_cart_item.", args);
      let r = await this.call(name, args, call.id);
      if (!r.ok && r.error.code === "DIFFERENT_RESTAURANT" && this.swap && this.cartDishes === 1 && !this.added.size) {
        // "X instead" about the only dish in the cart already says that the old one can go.
        args.replace_cart = true;
        r = await this.call(name, args);
      }
      if (r.ok) {
        this.added.add(key);
        if (args.replace_cart) this.removed = true;
      } else if (r.error.code === "DISH_NOT_FOUND" || (r.error.code === "OUT_OF_DELIVERY_AREA" && !this.dishes.some((d) => d.dish_id === args.dish_id))) {
        // Models often put a dish's name, or an id they made up, where the id belongs.
        const guess = String(args.dish_id);
        const matches = await this.searchFor(/^[a-z]{3,}( [a-z()]+)*$/i.test(guess) ? guess : foodWords(message));
        return refusal("DISH_NOT_FOUND", `"${guess}" is not the dish they asked for. Twiggy searched for it: ${matches} Add the best match by its dish_id.`);
      }
      return this.cartResult(r);
    }
    if (name === "update_cart_item") {
      // Otherwise a swap that finds no replacement would leave the user without the dish they had.
      if (this.swap && args.quantity === 0 && !this.added.size) return refuse("ADD_REPLACEMENT_FIRST", "This is a swap. Find a replacement and add it first, then remove the old dish. If there is none, keep the cart and tell the user.", args);
      if (args.quantity === 0 && [...this.added].some((k) => k.startsWith(`${args.dish_id}|`))) return refuse("JUST_ADDED", "You added this dish in this turn because the user asked for it. Keep it.", args);
      const r = await this.call(name, args, call.id);
      // The model mixed up the two tools: the user picked a dish from the list that is not in the cart yet.
      if (!r.ok && r.error.code === "NOT_IN_CART" && this.wantsAction && Number(args.quantity) > 0 && this.dishes.some((d) => d.dish_id === args.dish_id))
        return this.modelCall({ ...call, id: `${call.id}_add`, function: { name: "add_to_cart", arguments: JSON.stringify({ dish_id: args.dish_id, quantity: args.quantity }) } });
      if (r.ok && args.quantity === 0) this.removed = true;
      return this.cartResult(r);
    }
    if (name === "cancel_order") {
      const askedLast = asksToCancel(this.t.conversation.turns.at(-1)?.reply ?? "") && readConsent(message) === "plain_yes";
      if (!asksToCancel(message) && !askedLast) return refuse("NOT_REQUESTED", "The user did not ask to cancel an order. Ask them first.", args);
      const r = await this.call(name, args, call.id);
      if (r.ok) {
        this.orderId = r.data.order_id;
        this.t.emit({ type: "order", data: r.data });
      }
      return r;
    }
    const r = await this.call(name, args, call.id);
    if (r.ok && name === "search_restaurants") this.noteSearch(r, args);
    if (r.ok && name === "get_menu") this.looks.push({ found: r.data.dishes.some((d: any) => d.safe_for_user), askWhich: false });
    return r;
  }
  private cartResult(r: ToolResult): ToolResult {
    if (r.ok) {
      this.cartChanged = true;
      this.t.emit({ type: "cart", data: r.data });
    }
    return r;
  }
}

const refusal = (code: string, message: string): ToolResult => ({ ok: false, error: { code, message } });
