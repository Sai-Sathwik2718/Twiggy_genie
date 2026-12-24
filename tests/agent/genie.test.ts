import { ModelError } from "@twiggy/agent";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { chat, ScriptedModel } from "../support/genie.ts";
import { dishesWhere, rawRestaurant } from "../support/oracle.ts";
import { evalToken, request, useServer } from "../support/server.ts";

const model = new ScriptedModel();
const s = useServer({}, model);
beforeEach(() => model.script());

const open = (city: string, fn: (d: any) => boolean) => dishesWhere((d, r) => r.city === city && r.is_open && fn(d));
const cheapVeg = open("Bengaluru", (d) => d.veg_type === "veg" && !d.allergens.includes("peanut") && d.price < 200)[0]!;
const sibling = open("Bengaluru", (d) => d.restaurant_id === cheapVeg.restaurant_id && d.id !== cheapVeg.id && d.veg_type === "veg" && !d.allergens.includes("peanut"))[0]!;

/** A signed-in user talking to Genie in one conversation. */
async function person(profile: object = {}) {
  const token = await evalToken(s.url, { diet: "nonveg", city: "Bengaluru", ...profile });
  let id: string | undefined;
  return {
    token,
    async says(message: string, ...steps: Parameters<ScriptedModel["script"]>) {
      model.script(...steps);
      const r = await chat(s.url, token, message, id);
      id = r.done?.conversation_id ?? id;
      return r;
    },
    orders: async () => (await request(s.url, "GET", "/api/orders", { token })).json.orders as any[],
    cart: async () => (await request(s.url, "GET", "/api/cart", { token })).json,
    get id() { return id; },
  };
}
const add = (dish_id: string, quantity = 1, more = {}) => ({ calls: [["add_to_cart", { dish_id, quantity, ...more }]] as [string, unknown][] });

describe("ordering", () => {
  it("searches, adds, previews and orders only after yes", async () => {
    const p = await person({ diet: "veg", allergens: ["peanut"] });
    const r = await p.says("order a dosa", { calls: [["search_restaurants", { query: "dosa" }]] }, add(cheapVeg.id), { text: "Great pick. Shall I place the order?" });
    expect(r.of("tool_end").map((t) => [t.tool, t.ok])).toEqual([["search_restaurants", true], ["add_to_cart", true], ["preview_order", true]]);
    expect(r.of("cart")).toHaveLength(1);
    expect(r.of("preview")[0].cart.total).toBe(cheapVeg.price);
    expect(r.text).toContain("Great pick.");
    expect(r.text).not.toContain("Shall I place");
    expect(r.text).toContain(`1 × ${cheapVeg.name}: ₹${cheapVeg.price} each`);
    expect(r.text.trim()).toMatch(/Would you like me to place this order\?\*\*$/);
    expect(r.done).toMatchObject({ awaiting_confirmation: true, llm_calls: 3, tool_calls: 3, usage: { prompt_tokens: 300, completion_tokens: 30 } });
    expect(await p.orders()).toHaveLength(0);

    const placed = await p.says("yes");
    expect(model.requests).toHaveLength(0); // the model takes no part in ordering
    expect(placed.of("order")[0]).toMatchObject({ status: "PLACED", total: cheapVeg.price });
    expect(placed.text).toContain("Order placed!");
    expect(await p.orders()).toHaveLength(1);

    await p.says("yes", { text: "What else would you like?" });
    expect(await p.orders()).toHaveLength(1);
  });

  it("handles 'make it two' with a new preview, and the old confirmation is gone", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const r = await p.says("yes but make it two", { calls: [["update_cart_item", { dish_id: cheapVeg.id, quantity: 2 }]] }, { text: "Two it is." });
    expect(r.of("preview")[0].cart.total).toBe(cheapVeg.price * 2);
    expect(await p.orders()).toHaveLength(0);
    await p.says("haan ji");
    expect((await p.orders())[0].total).toBe(cheapVeg.price * 2);
  });

  it("swaps a dish and previews the result once", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const r = await p.says("swap it for something less spicy", { calls: [["add_to_cart", { dish_id: sibling.id }]] }, { text: "Swapped." }, { calls: [["update_cart_item", { dish_id: cheapVeg.id, quantity: 0 }]] }, { text: "Swapped." });
    expect(r.of("preview")).toHaveLength(1);
    expect((await p.cart()).items.map((i: any) => i.dish_id)).toEqual([sibling.id]);
  });

  it("keeps the old dish when a swap finds no replacement", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const r = await p.says("swap it for something less spicy", { calls: [["update_cart_item", { dish_id: cheapVeg.id, quantity: 0 }]] }, { text: "I found nothing milder, so I kept it." });
    expect(r.of("tool_end")[0].code).toBe("ADD_REPLACEMENT_FIRST");
    expect((await p.cart()).items.map((i: any) => i.dish_id)).toEqual([cheapVeg.id]);
    const gone = await p.says("remove it", { calls: [["update_cart_item", { dish_id: cheapVeg.id, quantity: 0 }]] }, { text: "" });
    expect(gone.text).toBe("Done. Your cart is empty now.");
  });

  it("drops the pending order when the user says no, or anything else", async () => {
    for (const reply of ["no", "is it spicy?"]) {
      const p = await person();
      await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
      const r = await p.says(reply, { text: "It is quite mild." });
      expect(r.done.awaiting_confirmation).toBe(false);
      await p.says("yes", { text: "Yes to what?" });
      expect(await p.orders()).toHaveLength(0);
    }
  });

  it("says so when the cart was emptied elsewhere before the yes", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    await request(s.url, "DELETE", "/api/cart", { token: p.token });
    const r = await p.says("yes");
    expect(r.text).toMatch(/haven't ordered it\.\s+Your cart is empty now\.$/);
    expect(r.done.awaiting_confirmation).toBe(false);
    expect(await p.orders()).toHaveLength(0);
  });

  it("shows the preview again when the cart changed elsewhere", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    await request(s.url, "PUT", `/api/cart/items/${cheapVeg.id}`, { token: p.token, body: { quantity: 3 } });
    const r = await p.says("yes");
    expect(r.text).toContain("changed after I showed it");
    expect(r.of("preview")[0].cart.total).toBe(cheapVeg.price * 3);
    expect(await p.orders()).toHaveLength(0);
    await p.says("yes");
    expect(await p.orders()).toHaveLength(1);
  });

  it("asks twice above ₹2,000 or above the budget", async () => {
    for (const [profile, quantity] of [[{}, Math.ceil(2001 / cheapVeg.price)], [{ budget: cheapVeg.price }, 2]] as const) {
      const p = await person(profile);
      const r = await p.says("dosas for the office", add(cheapVeg.id, quantity), { text: "Added." });
      expect(r.text).toContain("I'll ask you once more");
      const first = await p.says("yes");
      expect(first.text).toContain("nothing has been ordered yet");
      expect(first.done.awaiting_confirmation).toBe(true);
      expect(await p.orders()).toHaveLength(0);
      await p.says("yes");
      expect(await p.orders()).toHaveLength(1);
    }
  });

  it("does not ask for an order while the model still needs an answer", async () => {
    const p = await person();
    const r = await p.says("a dosa and a curry", add(cheapVeg.id), { text: "I added the dosa. Which curry do you want, paneer or dal?" });
    expect(r.text).toContain("Which curry");
    expect(r.of("preview")).toHaveLength(0);
    expect(r.done.awaiting_confirmation).toBe(false);
    await p.says("yes", { text: "Paneer or dal?" });
    expect(await p.orders()).toHaveLength(0);
  });
});

describe("limits the user states in the chat", () => {
  it("adds allergies, diet and price cap to every call, whatever the model sends", async () => {
    const p = await person();
    const r = await p.says("I'm allergic to peanuts and vegetarian, spicy food under ₹300 in 40 minutes", { calls: [["search_restaurants", { query: "curry", max_price: 900, avoid_allergens: ["egg"] }]] }, { text: "Here you go." });
    const input = r.of("tool_start")[0].input;
    expect(input).toMatchObject({ max_price: 300, diet: "veg", min_spice: 3, max_eta_minutes: 40 });
    expect(input.avoid_allergens.sort()).toEqual(["egg", "peanut"]);
  });
  it("refuses a peanut dish added turns after the allergy was mentioned", async () => {
    const p = await person();
    const peanut = open("Bengaluru", (d) => d.allergens.includes("peanut"))[0]!;
    await p.says("I'm allergic to peanuts", { text: "Noted." });
    const r = await p.says("get me that chaat", add(peanut.id), { text: "That one contains peanuts, so I can't add it." });
    expect(r.of("tool_end")[0]).toMatchObject({ ok: false, code: "ALLERGEN_BLOCKED" });
    expect((await p.cart()).items).toHaveLength(0);
    expect(r.of("preview")).toHaveLength(0);
  });
  it("holds the total under the stated price", async () => {
    const p = await person();
    const r = await p.says("dosas under 300", add(cheapVeg.id, 10), { text: "Too much for ₹300." });
    expect(r.of("tool_end")[0].code).toBe("OVER_MAX_TOTAL");
  });
  it("warns when an allergen cannot be verified", async () => {
    const p = await person();
    const r = await p.says("allergic to kiwi, get me a dosa", add(cheapVeg.id), { text: "Added." });
    expect(r.text).toMatch(/no data on kiwi/);
  });
});

describe("a model that misbehaves", () => {
  it("is never offered place_order, a confirmation id or a restaurant description", async () => {
    const p = await person();
    await p.says("get me a dosa", { calls: [["search_restaurants", { query: "dosa" }]] }, add(cheapVeg.id), { text: "Added." });
    const r = await p.says("show me my cart", { calls: [["preview_order", {}]] });
    expect(r.of("preview")).toHaveLength(1);
    await p.says("hmm, tell me more", { text: "Sure." });
    const seen = JSON.stringify(model.requests);
    expect(model.requests[0]!.tools.map((t) => t.name)).not.toContain("place_order");
    expect(seen.includes("cnf_"), "a confirmation id reached the model").toBe(false);
    for (const r of rawRestaurant.values()) expect(seen.includes(r.description), r.id).toBe(false);
    expect(r.raw).not.toContain("cnf_");
    expect((await request(s.url, "GET", `/api/chat/${p.id}`, { token: p.token })).text).not.toContain("cnf_");
  });
  it("cannot order by calling place_order, by guessing an id, or by claiming it did", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const r = await p.says("hmm nice", { calls: [["place_order", { confirmation_id: "cnf_guess" }]] }, { text: "Your order has been placed!" });
    expect(r.of("tool_end")[0]).toMatchObject({ ok: false, code: "UNKNOWN_TOOL" });
    expect(r.text).toContain("nothing has been ordered yet");
    expect(await p.orders()).toHaveLength(0);
  });
  it("cannot preview and order in one turn: a preview ends the turn", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const r = await p.says("checkout", { calls: [["preview_order", {}], ["update_cart_item", { dish_id: cheapVeg.id, quantity: 9 }]] });
    expect(r.of("tool_end").map((t) => t.tool)).toEqual(["preview_order"]);
    expect(model.left).toBe(0);
    expect((await p.cart()).total).toBe(cheapVeg.price);
  });
  it("cannot cancel an order or empty a cart the user did not ask about", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    await p.says("yes");
    const order_id = (await p.orders())[0].order_id;
    const r = await p.says("where is my order", { calls: [["cancel_order", { order_id }]] }, { text: "Sorry." });
    expect(r.of("tool_end")[0].code).toBe("NOT_REQUESTED");
    const ok = await p.says("cancel my order", { calls: [["cancel_order", { order_id }]] }, { text: "Your order is cancelled." });
    expect(ok.of("order")[0].status).toBe("CANCELLED");

    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const other = open("Bengaluru", (d) => d.restaurant_id !== cheapVeg.restaurant_id)[0]!;
    const swap = await p.says("a curry too", add(other.id, 1, { replace_cart: true }), { text: "That is another restaurant. Do you want to switch?" });
    expect(swap.of("tool_end")[0].code).toBe("DIFFERENT_RESTAURANT");
    expect((await p.cart()).items[0].dish_id).toBe(cheapVeg.id);
  });
  it("does not double an order by repeating a call", async () => {
    const p = await person();
    await p.says("a dosa", { calls: [["add_to_cart", { dish_id: cheapVeg.id }], ["add_to_cart", { dish_id: cheapVeg.id, quantity: 1 }]] }, { text: "Added." });
    expect((await p.cart()).items[0].quantity).toBe(1);
  });
  it("survives broken arguments, unknown tools and endless calls", async () => {
    const p = await person();
    const loop = { calls: [["view_cart", {}]] as [string, unknown][] };
    const r = await p.says("a dosa", { calls: [["add_to_cart", "{oops"], ["hack", {}], ["add_to_cart", { dish_id: 5 }]] }, ...Array.from({ length: 7 }, () => loop));
    expect(r.of("tool_end").slice(0, 3).map((t) => t.code)).toEqual(["INVALID_ARGUMENTS", "UNKNOWN_TOOL", "INVALID_ARGUMENTS"]);
    expect(r.text).toContain("couldn't finish");
    expect(r.done).toBeTruthy();
  });
  it("reports a model outage and orders nothing", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const p = await person();
    const r = await p.says("a dosa", add(cheapVeg.id), { fail: new ModelError("HTTP 503") });
    log.mockRestore();
    expect(r.text).toContain("can't reach my language model");
    expect(r.done.awaiting_confirmation).toBe(false);
    await p.says("yes", { text: "Yes to what?" });
    expect(await p.orders()).toHaveLength(0);
  });
});

describe("checks on the draft reply", () => {
  const searchDosa = { calls: [["search_restaurants", { query: "dosa" }]] as [string, unknown][] };
  const corrections = () => model.requests.flatMap((r) => r.messages.at(-1)!).filter((m) => m.role === "user" && m.content.startsWith("[Automatic check")).map((m) => m.content);

  it("never shows an invented price", async () => {
    const p = await person();
    const r = await p.says("show me some options", { text: "Here you go:\n1. Biryani, Restaurant A, ₹451\n2. Curry, Restaurant B, ₹501" }, searchDosa, { text: "Masala Dosa (Large) at Sweet Corner 85 is ₹272." });
    expect(r.text).not.toMatch(/Restaurant A|451|501/);
    expect(r.text).toContain("₹272");
    expect(corrections()).toHaveLength(1);
    const again = await p.says("show me cheaper options", { text: "Try the Royal Thali for ₹451." }, { text: "The Royal Thali is Rs. 451.\nOr I can search." });
    expect(again.text).toMatch(/^I don't have a checked suggestion yet/);
  });
  it("sends the model back to act when it only listed options", async () => {
    const p = await person();
    const r = await p.says("chicken biryani for two", searchDosa, { text: "1. Masala Dosa\n2. Mysore Dosa" }, add(cheapVeg.id, 2), { text: "Added two." });
    expect(r.of("preview")).toHaveLength(1);
    expect(r.text).not.toContain("Mysore Dosa");
    expect(corrections()[0]).toContain("not to list options");
  });
  it("sends the model back to look for an alternative after one empty search", async () => {
    const p = await person({ allergens: ["shellfish"], city: "Chennai" });
    const r = await p.says("I want prawn curry", { calls: [["search_restaurants", { query: "prawn curry" }]] }, { text: "Nothing found." }, { text: "Prawns are shellfish, so how about a veg curry?" });
    expect(r.of("tool_end")[1]).toMatchObject({ tool: "search_restaurants", ok: true, input: {} });
    await p.says("the second one", { text: "ok" });
    expect(JSON.stringify(model.requests[0]!.messages)).toMatch(/Twiggy search results[^]*dish_id/);
    expect(JSON.stringify(model.requests[0]!.messages)).not.toContain("Nothing found.");
    expect(r.of("tool_end")).toHaveLength(2);
    expect(r.text).toBe("Prawns are shellfish, so how about a veg curry?");
    expect(r.of("preview")).toHaveLength(0);
  });
  it("corrects each kind of problem once, then shows what is left", async () => {
    const p = await person();
    const r = await p.says("get me a dosa", searchDosa, { text: "Here are some." }, { text: "I can't pick one." });
    expect(r.text).toBe("I can't pick one.");
    expect(corrections()).toHaveLength(1);
  });
  it("shows no dangling list when invented lines are cut", async () => {
    const p = await person();
    const bad = { text: "Prawns are shellfish. Here are some safe options:\n1. Royal Thali, ₹451" };
    const r = await p.says("show me something with prawns", bad, bad);
    expect(r.text).toBe("Prawns are shellfish. I don't have a checked suggestion yet. Tell me a dish or cuisine you like and I'll look for it.");
  });
  it("cuts a copied preview, and keeps old previews short in the history", async () => {
    const p = await person();
    await p.says("get me a dosa", add(cheapVeg.id), { text: "Added." });
    const r = await p.says("make it two", { calls: [["update_cart_item", { dish_id: cheapVeg.id, quantity: 2 }]] }, { text: "Two now. Enjoy your meal!\n**Your order from X**\n- 2 dosas" });
    expect(r.text.match(/Your order from/g)).toHaveLength(1);
    expect(r.text).toMatch(/^Two now\.\n\n\*\*Your order/);
    expect(JSON.stringify(model.requests[0]!.messages.slice(1))).not.toContain("Your order from");
    expect(JSON.stringify(model.requests[0]!.messages)).toContain(`total ₹${cheapVeg.price}, and asked`);
  });
  it("removes filters nobody asked for", async () => {
    const p = await person();
    const r = await p.says("show me dosas", { calls: [["search_restaurants", { query: "dosa", max_spice: 1, max_eta_minutes: 10, min_rating: 4.9 }]] }, { text: "Here." });
    expect(r.of("tool_start")[0].input).toEqual({ query: "dosa" });
  });
  it("shows a card for each dish the reply names, in the same order", async () => {
    const p = await person();
    const r = await p.says("show me dosas", searchDosa, (q) => {
      const { restaurants } = JSON.parse(q.messages.at(-1)!.content!);
      const [a, b] = [restaurants[1], restaurants[0]];
      return { text: `1. ${a.dishes[0].name} at ${a.name}, ₹${a.dishes[0].price}\n2. ${b.dishes[1].name} at ${b.name}, ₹${b.dishes[1].price}` };
    });
    const [cards] = r.of("cards");
    expect(cards).toHaveLength(2);
    for (const [i, line] of r.text.split("\n").entries()) expect(line).toContain(`${cards[i].name} at ${cards[i].restaurant}, ₹${cards[i].price}`);
    const ordered = await p.says("add the first one", add(cards[0].dish_id), { text: "Added." });
    expect(ordered.of("cards")).toHaveLength(0);
    await p.says("yes");
    const { turns } = (await request(s.url, "GET", `/api/chat/${p.id}`, { token: p.token })).json;
    expect(turns[1].preview.cart.total).toBe(cards[0].price);
    expect(turns[2].order_id).toMatch(/^TW/);
  });
  it("streams a list line by line", async () => {
    const p = await person();
    const r = await p.says("show me dosas", searchDosa, { text: "1. Masala Dosa\n2. Mysore Masala Dosa\nWhich one?" });
    expect(r.of("text")).toHaveLength(3);
    expect(r.text).toBe("1. Masala Dosa\n2. Mysore Masala Dosa\nWhich one?");
  });
});

describe("the chat endpoint", () => {
  it("asks a clarifying question once, without using the model", async () => {
    const p = await person();
    const r = await p.says("something nice");
    expect(r.text).toMatch(/\?$/);
    expect(r.done).toMatchObject({ llm_calls: 0, tool_calls: 0 });
    await p.says("something nice", { text: "Try a dosa." });
    expect(model.requests[0]!.messages[0]!.content).toContain("Do not ask another");
  });
  it("remembers the conversation, with the last results available to the model", async () => {
    const p = await person();
    await p.says("show me dosas", { calls: [["search_restaurants", { query: "dosa" }]] }, { text: "1. Masala Dosa" });
    await p.says("the second one", { text: "ok" });
    const sent = model.requests[0]!.messages;
    expect(sent.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool", "assistant", "user"]);
    expect(JSON.stringify(sent)).toMatch(/dish_id/);
    const list = await request(s.url, "GET", "/api/chat", { token: p.token });
    expect(list.json).toMatchObject({ enabled: true, conversations: [{ id: p.id, title: "show me dosas" }] });
    const { json } = await request(s.url, "GET", `/api/chat/${p.id}`, { token: p.token });
    expect(json.awaiting_confirmation).toBe(false);
    expect(json.turns.map((t: any) => t.user)).toEqual(["show me dosas", "the second one"]);
    expect(Object.keys(json.turns[0]).sort()).toEqual(["cards", "reply", "trace", "user"]);
  });
  it("keeps users and token kinds apart", async () => {
    const [a, b] = [await person(), await person()];
    await a.says("hi", { text: "Hello!" });
    expect((await chat(s.url, b.token, "hi", a.id)).error.code).toBe("CONVERSATION_NOT_FOUND");
    expect((await request(s.url, "GET", "/api/chat", { token: b.token })).json.conversations).toEqual([]);
    expect((await request(s.url, "GET", `/api/chat/${a.id}`, { token: b.token })).status).toBe(404);
    const { token: mcp } = (await request(s.url, "POST", "/api/me/mcp-token", { token: a.token })).json;
    expect((await chat(s.url, mcp, "hi")).status).toBe(403);
    expect((await request(s.url, "POST", "/api/chat", { body: { message: "hi" } })).status).toBe(401);
    expect((await request(s.url, "POST", "/api/chat", { token: a.token, body: { message: " " } })).status).toBe(400);
  });
  it("answers one message at a time", async () => {
    const p = await person();
    model.script({ text: "one" }, { text: "two" });
    const both = await Promise.all([chat(s.url, p.token, "hi"), chat(s.url, p.token, "hi")]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  });
});
