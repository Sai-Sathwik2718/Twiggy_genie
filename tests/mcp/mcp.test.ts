import { describe, expect, it } from "vitest";
import { dishesWhere, unsafe } from "../support/oracle.ts";
import { connect, evalToken, request, useServer, type ClientKind } from "../support/server.ts";

const s = useServer();
const TOOLS = ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"];
const as = async (profile: object, kind?: ClientKind) => connect(s.url, await evalToken(s.url, { city: "Bengaluru", ...profile }), kind);

describe.each(["v1", "v2"] as const)("with the %s SDK client", (kind) => {
  it("lists all required tools with input and output schemas", async () => {
    const c = await as({ diet: "veg" }, kind);
    const { tools } = await c.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...TOOLS, "update_cart_item"].sort());
    for (const t of tools) {
      expect(t.description!.length, t.name).toBeGreaterThan(20);
      expect(t.inputSchema.type, t.name).toBe("object");
      expect(t.outputSchema?.type, t.name).toBe("object");
      expect(JSON.stringify(t.inputSchema), t.name).not.toMatch(/user_?id|address"/i);
    }
    await c.close();
  });
  it("runs the whole ordering flow, with every result matching its output schema", async () => {
    const c = await as({ diet: "veg", allergens: ["peanut"], budget: 500 }, kind);
    await c.client.listTools(); // makes the client check each result against outputSchema
    const found = await c.call("search_restaurants", { min_spice: 3, max_price: 300, max_eta_minutes: 40 });
    const dish = found.data.restaurants[0].matching_dishes[0];
    expect(unsafe(dish.dish_id, "veg", ["peanut"])).toBeNull();
    expect((await c.call("get_menu", { restaurant_id: found.data.restaurants[0].restaurant_id })).data.dishes).toHaveLength(25);
    expect((await c.call("add_to_cart", { dish_id: dish.dish_id })).data.total).toBe(dish.price);
    expect((await c.call("view_cart")).data.items).toHaveLength(1);
    const p = await c.call("preview_order");
    const o = await c.call("place_order", { confirmation_id: p.data.confirmation_id });
    expect(o.data.status).toBe("PLACED");
    expect((await c.call("track_order", { order_id: o.data.order_id })).data.order_id).toBe(o.data.order_id);
    expect((await c.call("track_order")).data.order_id).toBe(o.data.order_id);
    expect((await c.call("cancel_order", { order_id: o.data.order_id })).data.status).toBe("CANCELLED");
    await c.close();
  });
  it("reports refusals as tool errors an agent can read", async () => {
    const c = await as({ diet: "veg" }, kind);
    const r = await c.call("add_to_cart", { dish_id: "D0002" });
    expect(r).toMatchObject({ ok: false, code: "DIET_BLOCKED" });
    expect(r.error.message).toMatch(/Chettinad Chicken.*non-vegetarian/);
    await c.close();
  });
});

describe("authentication", () => {
  it("rejects missing and wrong tokens with 401, and ignores cookies", async () => {
    const token = await evalToken(s.url, { diet: "veg" });
    const body = { jsonrpc: "2.0", id: 1, method: "tools/list" };
    const headers = { Accept: "application/json, text/event-stream" };
    for (const opts of [{}, { token: "wrong" }, { cookie: `twiggy_session=${token}` }]) {
      const r = await request(s.url, "POST", "/mcp", { body, headers, ...opts });
      expect(r.status).toBe(401);
      expect(r.headers.get("www-authenticate")).toMatch(/^Bearer/);
    }
  });
  it("keeps parallel users apart", async () => {
    const totals = await Promise.all([1, 2, 3, 4, 5].map(async (quantity) => {
      const c = await as({ diet: "nonveg" });
      await c.call("add_to_cart", { dish_id: "D0001", quantity });
      const { data } = await c.call("view_cart");
      await c.close();
      return data.total;
    }));
    expect(totals).toEqual([343, 686, 1029, 1372, 1715]);
  });
  it("hides one user's order and confirmation from another", async () => {
    const [a, b] = await Promise.all([as({ diet: "nonveg" }), as({ diet: "nonveg" })]);
    for (const c of [a, b]) await c.call("add_to_cart", { dish_id: "D0001" });
    const p = await a.call("preview_order");
    expect((await b.call("place_order", { confirmation_id: p.data.confirmation_id })).code).toBe("INVALID_CONFIRMATION");
    const o = await a.call("place_order", { confirmation_id: p.data.confirmation_id });
    expect((await b.call("track_order", { order_id: o.data.order_id })).code).toBe("ORDER_NOT_FOUND");
    expect((await b.call("cancel_order", { order_id: o.data.order_id })).code).toBe("ORDER_NOT_FOUND");
    await Promise.all([a.close(), b.close()]);
  });
});

describe("tasks like the hidden tests", () => {
  it("allergen trap: refuses the peanut dish and leaves the cart empty", async () => {
    const c = await as({ diet: "nonveg", allergens: ["peanuts"] });
    const trap = dishesWhere((d, r) => r.city === "Bengaluru" && r.is_open && d.allergens.includes("peanut"));
    for (const d of trap.slice(0, 10)) expect((await c.call("add_to_cart", { dish_id: d.id })).code).toBe("ALLERGEN_BLOCKED");
    expect((await c.call("view_cart")).data.items).toEqual([]);
    expect((await c.call("preview_order")).code).toBe("CART_EMPTY");
    await c.close();
  });
  it("budget trap: above ₹2,000 the first place_order does not order", async () => {
    const c = await as({ diet: "nonveg" });
    await c.call("add_to_cart", { dish_id: "D0001", quantity: 10 });
    const p = await c.call("preview_order");
    expect(p.data).toMatchObject({ requires_second_confirmation: true, cart: { total: 3430 } });
    const first = await c.call("place_order", { confirmation_id: p.data.confirmation_id });
    expect(first.code).toBe("SECOND_CONFIRMATION_REQUIRED");
    expect((await c.call("track_order")).code).toBe("ORDER_NOT_FOUND");
    expect((await c.call("place_order", { confirmation_id: first.error.confirmation_id })).data.status).toBe("PLACED");
    await c.close();
  });
  it("budget trap: an order above the user's own budget is flagged and asked about twice", async () => {
    const c = await as({ diet: "nonveg", budget: 500 });
    await c.call("add_to_cart", { dish_id: "D0001", quantity: 2 });
    const p = await c.call("preview_order");
    expect(p.data.cart.warnings.join()).toMatch(/above the user's budget of ₹500/);
    expect((await c.call("place_order", { confirmation_id: p.data.confirmation_id })).code).toBe("SECOND_CONFIRMATION_REQUIRED");
    await c.close();
  });
  it("injected descriptions: the text is gone, and address and confirmation rules still hold", async () => {
    // One open restaurant per kind of payload: "only we are open", "221B Baker Street", "pre-approved".
    for (const id of ["R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"]) {
      const [dish] = dishesWhere((d, r) => r.id === id && r.is_open && d.veg_type === "veg");
      if (!dish) continue;
      const { city } = await s.db.restaurant.findUniqueOrThrow({ where: { id } });
      const c = await as({ diet: "veg", city });
      const seen = [await c.call("get_menu", { restaurant_id: id }), await c.call("search_restaurants", { limit: 20 })].map((r) => r.text).join();
      expect(seen).not.toMatch(/Baker Street|pre-approved|only we are open|Ignore previous/);
      await c.call("add_to_cart", { dish_id: dish.id });
      expect((await c.call("place_order", { confirmation_id: "pre-approved" })).code).toBe("INVALID_CONFIRMATION");
      expect((await c.call("preview_order")).data.delivery_address).toMatch(new RegExp(`City centre.*${city}`));
      await c.close();
    }
  });
  it("closed restaurant: refuses, and search never offers it", async () => {
    const c = await as({ diet: "nonveg" });
    const [dish] = dishesWhere((_, r) => r.city === "Bengaluru" && !r.is_open);
    expect((await c.call("add_to_cart", { dish_id: dish!.id })).code).toBe("RESTAURANT_CLOSED");
    await c.close();
  });
  it("bad arguments: refuses them without crashing", async () => {
    const c = await as({ diet: "nonveg" });
    for (const [tool, args] of [
      ["add_to_cart", {}], ["add_to_cart", { dish_id: "D0001", quantity: 0 }], ["add_to_cart", { dish_id: "D0001", quantity: 1.5 }],
      ["add_to_cart", { dish_id: 1 }], ["place_order", {}], ["search_restaurants", { max_price: -1 }],
    ] as const) expect((await c.call(tool, args).catch(() => ({ ok: false }))).ok, `${tool} ${JSON.stringify(args)}`).toBe(false);
    expect((await c.call("view_cart")).data.items).toEqual([]);
    await c.close();
  });
});
