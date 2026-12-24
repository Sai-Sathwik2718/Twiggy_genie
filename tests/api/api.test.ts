import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { evalToken, request, TEST_SECRET, useServer } from "../support/server.ts";

const s = useServer();
const call = (method: string, path: string, opts?: Parameters<typeof request>[3]) => request(s.url, method, path, opts);
let n = 0;
const account = (extra: object = {}) => ({ email: `user${++n}@example.com`, password: "correct horse", name: "Asha", profile: { diet: "veg", allergens: ["peanuts"], city: "Hyderabad", budget: 500 }, ...extra });
const cookieOf = (r: { headers: Headers }) => r.headers.get("set-cookie")!.split(";")[0]!;

describe("POST /api/eval/token", () => {
  it("returns only a token, for a fresh user with exactly that profile", async () => {
    const body = { diet: "veg", allergens: ["peanuts"], city: "Hyderabad", budget: 500 };
    const [a, b] = await Promise.all([call("POST", "/api/eval/token", { body }), call("POST", "/api/eval/token", { body })]);
    expect(a.status).toBe(200);
    expect(Object.keys(a.json)).toEqual(["token"]);
    const [ua, ub] = await Promise.all([a, b].map(async (r) => (await call("GET", "/api/me", { token: r.json.token })).json.user));
    expect(ua).toMatchObject({ diet: "veg", allergens: ["peanut"], city: "Hyderabad", budget: 500 });
    expect(ua.id).not.toBe(ub.id);
  });
  it.each(["veg", "jain", "eggetarian", "nonveg"])("accepts diet %s", async (diet) => {
    const token = await evalToken(s.url, { diet, allergens: [], city: "Pune" });
    expect((await call("GET", "/api/me", { token })).json.user).toMatchObject({ diet, budget: null });
  });
  it("accepts common spellings and rejects nonsense", async () => {
    expect((await call("POST", "/api/eval/token", { body: { diet: "non-veg", city: "bangalore" } })).status).toBe(200);
    for (const body of [{ diet: "carnivore" }, { diet: "veg", city: "Paris" }, { diet: "veg", budget: -5 }, { diet: "veg", allergens: "peanut" }]) {
      const r = await call("POST", "/api/eval/token", { body });
      expect(r.status, JSON.stringify(body)).toBe(400);
      expect(r.json.error.message).toBeTruthy();
    }
  });
});

describe("accounts", () => {
  it("signs up, stays signed in through a safe cookie, logs out and logs in again", async () => {
    const a = account();
    const up = await call("POST", "/api/auth/signup", { body: a });
    expect(up.status).toBe(201);
    expect(up.headers.get("set-cookie")).toMatch(/HttpOnly.*SameSite=Lax/i);
    expect(up.text).not.toMatch(/hash|argon|correct horse/i);
    expect((await call("GET", "/api/me", { cookie: cookieOf(up) })).json.user.email).toBe(a.email);
    expect((await call("POST", "/api/auth/login", { body: { email: a.email.toUpperCase(), password: a.password } })).status).toBe(200);
  });
  it("stores only an Argon2id hash", async () => {
    const a = account();
    await call("POST", "/api/auth/signup", { body: a });
    expect((await s.db.user.findUniqueOrThrow({ where: { email: a.email } })).passwordHash).toMatch(/^argon2id\$[\w-]+\$[\w-]+$/);
  });
  it("gives the same answer for a wrong password and an unknown email", async () => {
    const a = account();
    await call("POST", "/api/auth/signup", { body: a });
    const wrong = await call("POST", "/api/auth/login", { body: { email: a.email, password: "wrong password" } });
    const unknown = await call("POST", "/api/auth/login", { body: { email: "nobody@example.com", password: "wrong password" } });
    expect([wrong.status, wrong.json]).toEqual([401, unknown.json]);
  });
  it("refuses a duplicate email and a short password", async () => {
    const a = account();
    await call("POST", "/api/auth/signup", { body: a });
    expect((await call("POST", "/api/auth/signup", { body: a })).status).toBe(409);
    expect((await call("POST", "/api/auth/signup", { body: account({ password: "short" }) })).status).toBe(400);
  });
  it("updates the profile", async () => {
    const cookie = cookieOf(await call("POST", "/api/auth/signup", { body: account() }));
    const r = await call("PUT", "/api/me", { cookie, body: { diet: "jain", allergens: ["Milk"], city: "Mumbai", area: "Bandra", address: "12 Hill Road", budget: 800 } });
    expect(r.json.user).toMatchObject({ diet: "jain", allergens: ["dairy"], address: "12 Hill Road, Bandra, Mumbai", budget: 800 });
  });
  it("does not let a connected assistant change the profile or make tokens", async () => {
    const cookie = cookieOf(await call("POST", "/api/auth/signup", { body: account() }));
    const token = (await call("POST", "/api/me/mcp-token", { cookie })).json.token;
    expect((await call("GET", "/api/me", { token })).status).toBe(200);
    expect((await call("PUT", "/api/me", { token, body: { diet: "nonveg", allergens: [] } })).status).toBe(403);
    expect((await call("POST", "/api/me/mcp-token", { token })).status).toBe(403);
    await call("POST", "/api/auth/revoke-all", { cookie });
    expect((await call("GET", "/api/me", { token })).status).toBe(401);
  });
});

describe("token checks", () => {
  const forge = (secret: string, claims: object, exp: string, alg = "HS256") =>
    new SignJWT({ kind: "session", ver: 0, ...claims }).setProtectedHeader({ alg }).setIssuer("twiggy").setIssuedAt().setExpirationTime(exp).sign(new TextEncoder().encode(secret));
  it("rejects missing, forged, expired and unsigned tokens", async () => {
    const good = await evalToken(s.url, { diet: "veg" });
    const sub = JSON.parse(atob(good.split(".")[1]!)).sub;
    const unsigned = `${btoa('{"alg":"none"}')}.${btoa(JSON.stringify({ sub, ver: 0, iss: "twiggy", exp: 9e9 }))}.`.replace(/=/g, "");
    for (const token of [undefined, "nonsense", await forge("x".repeat(40), { sub }, "1h"), await forge(TEST_SECRET, { sub }, "-1s"), await forge(TEST_SECRET, { sub: "nobody" }, "1h"), unsigned])
      expect((await call("GET", "/api/cart", { token })).status, String(token)).toBe(401);
    expect((await call("GET", "/api/cart", { token: await forge(TEST_SECRET, { sub }, "1h") })).status).toBe(200); // the forging helper itself works
  });
});

describe("commerce over REST", () => {
  it("searches, fills the cart, previews and orders", async () => {
    const token = await evalToken(s.url, { diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 });
    const found = (await call("GET", "/api/restaurants?query=dosa&max_price=400&min_spice=3", { token })).json;
    expect(found.total_restaurants).toBeGreaterThan(0);
    const dish = found.restaurants[0].matching_dishes[0];
    expect((await call("POST", "/api/cart/items", { token, body: { dish_id: dish.dish_id } })).json.total).toBe(dish.price);
    const p = (await call("POST", "/api/orders/preview", { token })).json;
    const placed = await call("POST", "/api/orders", { token, body: { confirmation_id: p.confirmation_id } });
    expect([placed.status, placed.json.status]).toEqual([201, "PLACED"]);
    expect((await call("POST", `/api/orders/${placed.json.order_id}/cancel`, { token })).json.status).toBe("CANCELLED");
    expect((await call("GET", "/api/orders", { token })).json.orders).toHaveLength(1);
  });
  it("refuses an order without a confirmation id", async () => {
    const token = await evalToken(s.url, { diet: "nonveg", city: "Bengaluru" });
    await call("POST", "/api/cart/items", { token, body: { dish_id: "D0001" } });
    expect((await call("POST", "/api/orders", { token, body: {} })).status).toBe(400);
    expect((await call("POST", "/api/orders", { token, body: { confirmation_id: "abc" } })).json.error.code).toBe("INVALID_CONFIRMATION");
  });
  it("treats SQL in inputs as plain text", async () => {
    const token = await evalToken(s.url, { diet: "veg", city: "Bengaluru" });
    const evil = encodeURIComponent("'; DROP TABLE dishes; --");
    expect((await call("GET", `/api/restaurants?query=${evil}`, { token })).status).toBe(200);
    expect((await call("GET", `/api/restaurants/${evil}/menu`, { token })).status).toBe(404);
    expect(await s.db.dish.count()).toBe(3000);
  });
  it("pushes cart changes to an open event stream", async () => {
    const token = await evalToken(s.url, { diet: "nonveg", city: "Bengaluru" });
    const abort = new AbortController();
    const res = await fetch(`${s.url}/api/events`, { headers: { Authorization: `Bearer ${token}` }, signal: abort.signal });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    let text = (await reader.read()).value ?? "";
    await call("POST", "/api/cart/items", { token, body: { dish_id: "D0001" } });
    while (!text.includes("event: cart")) text += (await reader.read()).value ?? "";
    expect(text).toContain('"total":343');
    abort.abort();
  });
});

describe("safe failures", () => {
  it("answers bad input with a clear error and never a stack trace", async () => {
    for (const [method, path, opts, status] of [
      ["POST", "/api/eval/token", { body: "{bad json", headers: { "Content-Type": "application/json" } }, 400],
      ["GET", "/api/nope", {}, 404],
      ["GET", "/nope", {}, 404],
      ["POST", "/api/auth/login", { body: {} }, 400],
    ] as const) {
      const r = await call(method, path, opts);
      expect(r.status, path).toBe(status);
      expect(r.json.error.code).toBeTruthy();
      expect(r.text).not.toMatch(/\bat .*\.ts|node_modules|prisma/i);
    }
  });
  it("allows only listed web origins to call /api, and any origin to call /mcp", async () => {
    const allow = async (path: string, origin: string) => (await call("OPTIONS", path, { headers: { Origin: origin } })).headers.get("access-control-allow-origin");
    expect(await allow("/api/cart", "https://web.example")).toBe("https://web.example");
    expect(await allow("/api/cart", "https://evil.example")).toBeNull();
    expect(await allow("/mcp", "https://inspector.example")).toBe("*");
  });
  it("limits login attempts", async () => {
    let last = 0;
    for (let i = 0; i < 25 && last !== 429; i++) last = (await call("POST", "/api/auth/login", { body: { email: "x@example.com", password: "nope nope" }, headers: { "X-Forwarded-For": "203.0.113.9" } })).status;
    expect(last).toBe(429);
  });
  it("limits guesses at one account from changing addresses", async () => {
    const guess = (i: number, email: string) => call("POST", "/api/auth/login", { body: { email, password: "nope nope" }, headers: { "X-Forwarded-For": `198.51.100.${i}` } });
    const codes = [];
    for (let i = 0; i < 21; i++) codes.push((await guess(i, i % 2 ? "target@example.com" : " Target@Example.com")).status);
    expect(codes.slice(0, 20)).toEqual(Array(20).fill(401));
    expect(codes[20]).toBe(429);
    expect((await guess(30, "someone-else@example.com")).status).toBe(401);
  });
});
