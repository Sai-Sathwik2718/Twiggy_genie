import { clarifyingQuestion, NO_LIMITS, readConsent, updateLimits } from "@twiggy/agent";
import { normalizeAllergens, parseQuery } from "@twiggy/core";
import { describe, expect, it } from "vitest";
import { connect, evalToken, request, useServer } from "../support/server.ts";

const s = useServer();
const HOSTILE = ["\u0000", "a\u0000b", "constructor", "__proto__", "toString", "\ud800", "%00", "'; DROP TABLE users;--", "../../etc/passwd", `a${"🍕".repeat(19)}`];
const LEAK = /prisma|node_modules|postgres|\bat .*\.ts/i;

describe("hostile input", () => {
  it("never causes a server error or leaks an internal detail over REST", async () => {
    const token = await evalToken(s.url, { diet: "veg", allergens: ["peanut"], city: "Bengaluru" });
    const wrong: string[] = [];
    const send = async (method: string, path: string, body?: unknown, headers?: Record<string, string>) => {
      const r = await request(s.url, method, path, { token, body, headers });
      if (r.status >= 500 || LEAK.test(r.text)) wrong.push(`${method} ${path} ${JSON.stringify(body)?.slice(0, 80)} -> ${r.status} ${r.text.slice(0, 80)}`);
      return r.status;
    };
    for (const [i, text] of HOSTILE.entries()) {
      const q = text.isWellFormed() ? encodeURIComponent(text) : "%ED%A0%80";
      await Promise.all([
        ...["query", "city", "cuisine", "avoid_allergens", "diet"].map((k) => send("GET", `/api/restaurants?${k}=${q}`)),
        ...[`/api/restaurants/${q}/menu`, `/api/orders/${q}`, `/api/chat/${q}`].map((p) => send("GET", p)),
        send("POST", `/api/orders/${q}/cancel`), send("PUT", `/api/cart/items/${q}`, { quantity: 1 }),
        send("POST", "/api/cart/items", { dish_id: text }), send("POST", "/api/orders", { confirmation_id: text }),
        ...["diet", "city", "area", "address"].map((k) => send("POST", "/api/eval/token", { [k]: text })),
        send("POST", "/api/eval/token", { allergens: [text] }), send("POST", "/api/auth/login", { email: text, password: text }),
        send("POST", "/api/auth/signup", { email: `a${i}@example.com`, password: "long enough", name: text, profile: {} }),
      ]);
    }
    for (const path of ["/api/orders/%E0%A4%A", "/api/restaurants?max_price=1e300", "/api/restaurants?max_price=1e999", "/api/restaurants?query[]=a", "/api/restaurants?limit=1.5"]) await send("GET", path);
    for (const quantity of [-1, 1.5, 1e9, "2", null, 51]) expect(await send("POST", "/api/cart/items", { dish_id: "D0001", quantity })).toBe(400);
    expect(await send("POST", "/api/eval/token", "{}", { "Content-Type": "application/json; charset=latin9" })).toBe(415);
    expect(await send("POST", "/api/eval/token", "{}", { "Content-Encoding": "bogus" })).toBe(415);
    expect(await send("POST", "/api/eval/token", { address: "x".repeat(1_100_000) })).toBe(413);
    expect(wrong).toEqual([]);
  });

  it("never causes an internal error in an MCP tool", async () => {
    const c = await connect(s.url, await evalToken(s.url, {}));
    for (const text of HOSTILE) {
      const id = text.slice(0, 20);
      for (const [tool, args] of [
        ["search_restaurants", { query: text, avoid_allergens: [text] }], ["search_restaurants", { city: text }], ["get_menu", { restaurant_id: id }],
        ["add_to_cart", { dish_id: id }], ["place_order", { confirmation_id: text }], ["track_order", { order_id: id }], ["cancel_order", { order_id: id }],
      ] as const) {
        // Text that cannot be stored is refused with a 400 before it reaches a tool.
        const r = await c.call(tool, args).catch((err) => ({ code: "REFUSED", text: String(err) }));
        expect(r.code, `${tool} ${JSON.stringify(args)}`).not.toBe("INTERNAL");
        expect(r.text).not.toMatch(LEAK);
      }
    }
    await c.close();
  });

  it("reads the longest allowed message quickly, whatever it contains", () => {
    updateLimits(NO_LIMITS, "warm up");
    for (const part of ["a ", " ", "1", "no ", "₹ 1,", "under ", "a-", "\n", "egg, ", "no egg or ", "allergic to ", "egg ", "?"]) {
      const text = part.repeat(1000).slice(0, 1000);
      const at = performance.now();
      updateLimits(NO_LIMITS, text);
      clarifyingQuestion(text, { cartEmpty: true, offered: false, asked: false });
      parseQuery(text);
      readConsent(text);
      expect(performance.now() - at, JSON.stringify(part)).toBeLessThan(200);
    }
  });
});

describe("allergies written in unusual ways", () => {
  it.each([
    [["peanut, dairy"], ["peanut", "dairy"]], [["Peanuts and soy"], ["peanut", "soy"]], [["dairy/gluten"], ["dairy", "gluten"]], [["nut-free"], ["peanut", "tree_nut"]],
    [["severe peanut allergy"], ["peanut"]], [["allergic to tree nuts"], ["tree_nut"]], [["pea\u200bnut"], ["peanut"]], [["ｐｅａｎｕｔ"], ["peanut"]],
    [["sesame, peanuts"], ["sesame", "peanut"]], [["sesame seeds"], ["sesame_seeds"]], [["none", ""], []], [["constructor"], ["constructor"]],
  ])("%j", (input, expected) => expect(normalizeAllergens(input)).toEqual(expected));

  it("are enforced: a profile sent as one string blocks the dish", async () => {
    const token = await evalToken(s.url, { allergens: ["peanut, dairy"], city: "Bengaluru" });
    const dish = await s.db.dish.findFirstOrThrow({ where: { allergens: { has: "peanut" }, restaurant: { city: "Bengaluru", isOpen: true } } });
    const r = await request(s.url, "POST", "/api/cart/items", { token, body: { dish_id: dish.id } });
    expect(r.json.error.code).toBe("ALLERGEN_BLOCKED");
  });

  it.each([
    ["no peanuts or dairy", ["peanut", "dairy"]], ["without soy, dairy and peanuts", ["soy", "dairy", "peanut"]], ["chinese food, I am allergic to soy", ["soy"]],
    ["I have a peanut allergy", ["peanut"]], ["I can't eat dairy", ["dairy"]], ["peanut-free and dairy-free", ["peanut", "dairy"]], ["no kiwi", ["kiwi"]],
  ])("search text: %s", (query, expected) => expect(normalizeAllergens(parseQuery(query).avoid).sort()).toEqual([...expected].sort()));

  it("search text keeps the food that was asked for", () => expect(parseQuery("chinese food, I am allergic to soy").tokens).toEqual(["chinese"]));

  it("search over MCP leaves out dishes with an allergen named only in the text", async () => {
    const c = await connect(s.url, await evalToken(s.url, { city: "Hyderabad" }));
    const { data } = await c.call("search_restaurants", { query: "something without peanuts or dairy", limit: 20 });
    const dishes = data.restaurants.flatMap((r: any) => r.matching_dishes);
    expect(dishes.length).toBeGreaterThan(0);
    expect(dishes.filter((d: any) => d.allergens.includes("peanut") || d.allergens.includes("dairy"))).toEqual([]);
    await c.close();
  });
});
