import { SignJWT } from "jose";
import { describe, expect, it } from "vitest";
import { rateLimit } from "../../apps/api/src/auth.ts";
import { chat, ScriptedModel } from "../support/genie.ts";
import { evalToken, request, TEST_SECRET, useServer } from "../support/server.ts";

const model = new ScriptedModel();
const s = useServer({ chatTurnsPerHour: 45, secureCookies: true }, model);
/** No proxy in front, so X-Forwarded-For must count for nothing. */
const direct = useServer({ trustProxy: 0 });
const proxied = useServer({ trustProxy: 2 });
const call = (method: string, path: string, opts?: Parameters<typeof request>[3]) => request(s.url, method, path, opts);
const userOf = async (token: string) => (await call("GET", "/api/me", { token })).json.user;

const PRIVATE = [
  ["GET", "/api/me"], ["PUT", "/api/me"], ["POST", "/api/me/mcp-token"], ["POST", "/api/auth/revoke-all"], ["GET", "/api/restaurants"], ["GET", "/api/restaurants/R001/menu"],
  ["GET", "/api/cart"], ["DELETE", "/api/cart"], ["POST", "/api/cart/items"], ["PUT", "/api/cart/items/D0001"], ["POST", "/api/orders/preview"], ["POST", "/api/orders"],
  ["GET", "/api/orders"], ["GET", "/api/orders/X"], ["POST", "/api/orders/X/cancel"], ["GET", "/api/chat"], ["GET", "/api/chat/X"], ["POST", "/api/chat"], ["GET", "/api/events"], ["POST", "/mcp"],
] as const;

describe("signing in", () => {
  it.each(PRIVATE)("%s %s needs a token", async (method, path) => expect((await call(method, path, method === "GET" ? {} : { body: {} })).status).toBe(401));

  it("refuses tokens that were altered, signed by someone else, from another issuer or for nobody", async () => {
    const good = await evalToken(s.url, {});
    const { id } = await userOf(good);
    const sign = (secret: string, issuer: string, sub: string, ver = 0) =>
      new SignJWT({ kind: "session", ver }).setProtectedHeader({ alg: "HS256" }).setIssuer(issuer).setSubject(sub).setExpirationTime("1h").sign(new TextEncoder().encode(secret));
    const [head, , signature] = good.split(".");
    const claims = Buffer.from(JSON.stringify({ kind: "session", ver: 0, iss: "twiggy", sub: id, exp: 9e9 })).toString("base64url");
    const none = `${Buffer.from('{"alg":"none"}').toString("base64url")}.${claims}.`;
    for (const token of [`${head}.${claims}.${signature}`, none, await sign("x".repeat(40), "twiggy", id), await sign(TEST_SECRET, "other", id), await sign(TEST_SECRET, "twiggy", "nobody"), await sign(TEST_SECRET, "twiggy", id, 7)])
      expect((await call("GET", "/api/me", { token })).status).toBe(401);
    expect((await call("GET", "/api/me", { token: await sign(TEST_SECRET, "twiggy", id) })).status).toBe(200); // the same recipe with nothing wrong
  });

  it("stops sending to an open stream once its token is revoked", async () => {
    const token = await evalToken(s.url, {});
    const { id } = await userOf(token);
    const res = await fetch(`${s.url}/api/events`, { headers: { Authorization: `Bearer ${token}` } });
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    expect((await reader.read()).value).toContain("ready");
    await call("POST", "/api/auth/revoke-all", { token });
    await s.shop.clear(await s.db.user.findUniqueOrThrow({ where: { id } }));
    expect(await reader.read()).toEqual({ done: true, value: undefined });
  });

  it("ignores the cookie on a request caused by another site", async () => {
    const r = await call("POST", "/api/auth/signup", { body: { email: "csrf@example.com", password: "long enough", name: "C", profile: {} } });
    const set = r.headers.get("set-cookie")!;
    expect(set).toMatch(/HttpOnly/);
    expect(set).toMatch(/Secure/);
    expect(set).toMatch(/SameSite=Lax/);
    const cookie = set.split(";")[0]!;
    expect((await call("POST", "/api/orders/preview", { cookie, headers: { "Sec-Fetch-Site": "same-origin" } })).json.error.code).toBe("CART_EMPTY");
    expect((await call("POST", "/api/orders/preview", { cookie, headers: { "Sec-Fetch-Site": "cross-site" } })).status).toBe(401);
  });

  it("marks answers as private and https-only", async () => {
    const { headers } = await call("GET", "/api/me", { token: await evalToken(s.url, {}) });
    expect(headers.get("cache-control")).toBe("no-store");
    expect(headers.get("strict-transport-security")).toContain("max-age");
    expect(headers.get("x-powered-by")).toBeNull();
  });
});

describe("other people's data", () => {
  it("is out of reach for orders, chats and carts, and a user id in the request changes nothing", async () => {
    const [a, b] = await Promise.all([evalToken(s.url, { city: "Bengaluru" }), evalToken(s.url, { city: "Bengaluru" })]);
    const { id } = await userOf(a);
    await call("POST", "/api/cart/items", { token: a, body: { dish_id: "D0001" } });
    const preview = (await call("POST", "/api/orders/preview", { token: a })).json;
    expect((await call("POST", "/api/orders", { token: b, body: { confirmation_id: preview.confirmation_id } })).status).toBe(403);
    const order = (await call("POST", "/api/orders", { token: a, body: { confirmation_id: preview.confirmation_id } })).json;
    expect(order.status).toBe("PLACED");
    expect((await call("GET", `/api/orders/${order.order_id}`, { token: b })).status).toBe(404);
    expect((await call("POST", `/api/orders/${order.order_id}/cancel`, { token: b, body: { user_id: id } })).status).toBe(404);
    expect((await call("GET", `/api/orders?user_id=${id}&userId=${id}`, { token: b, headers: { "X-User-Id": id } })).json.orders).toEqual([]);

    const { done } = await chat(s.url, a, "I am hungry");
    expect((await call("GET", `/api/chat/${done.conversation_id}`, { token: a })).status).toBe(200);
    expect((await call("GET", `/api/chat/${done.conversation_id}`, { token: b })).status).toBe(404);
    expect((await call("POST", "/api/chat", { token: b, body: { message: "yes", conversation_id: done.conversation_id } })).status).toBe(404);
    expect((await call("GET", `/api/orders/${order.order_id}`, { token: a })).json.status).not.toBe("CANCELLED");
  });

  it("cannot be claimed through the profile", async () => {
    const [a, b] = await Promise.all([evalToken(s.url, {}), evalToken(s.url, {})]);
    const { id } = await userOf(a);
    await call("PUT", "/api/me", { token: b, body: { diet: "jain", id, userId: id, email: "x@example.com", tokenVersion: 9 } });
    expect(await userOf(a)).toMatchObject({ id, diet: "nonveg" });
    expect((await userOf(b)).email).toBeNull();
  });
});

describe("limits", () => {
  it("a made-up client address does not reset a limit", async () => {
    const statuses = [];
    for (let i = 0; i < 21; i++)
      statuses.push((await request(direct.url, "POST", "/api/auth/signup", { body: { email: `f${i}@example.com`, password: "long enough", name: "F", profile: {} }, headers: { "X-Forwarded-For": `10.0.0.${i}` } })).status);
    expect(statuses).toEqual([...Array(20).fill(201), 429]);
  });

  it("behind two proxies, the client's own address is found whatever else the header claims", async () => {
    const seen = async (server: { url: string }) => (await request(server.url, "GET", "/api/health", { headers: { "X-Forwarded-For": "1.1.1.1, 198.51.100.7, 10.0.0.1" } })).json.client;
    expect(await seen(proxied)).toBe("198.51.100.7");
    expect(await seen(direct)).toMatch(/127\.0\.0\.1$/);
  });

  it("chat is limited per user, and for everyone together", async () => {
    const send = (token: string) => call("POST", "/api/chat", { token, body: { message: "I am hungry" } }).then((r) => r.status);
    const many = async (token: string, n: number) => {
      const out: number[] = [];
      for (let i = 0; i < n; i++) out.push(await send(token));
      return out;
    };
    const [a, b] = await Promise.all([evalToken(s.url, {}), evalToken(s.url, {})]);
    const first = await many(a, 31);
    expect([first.slice(0, 30).every((x) => x === 200), first[30]]).toEqual([true, 429]);
    // Another user still gets answers, until everyone together reaches the hourly limit of 45.
    const second = await many(b, 20);
    expect(second[0]).toBe(200);
    expect(second.at(-1)).toBe(429);
  });

  it("a batch counts as many calls as it holds", async () => {
    const token = await evalToken(direct.url, {});
    const batch = Array.from({ length: 90 }, (_, id) => ({ jsonrpc: "2.0", id, method: "ping" }));
    const statuses = [];
    for (let i = 0; i < 14; i++) statuses.push((await request(direct.url, "POST", "/mcp", { token, body: batch, headers: { Accept: "application/json, text/event-stream" } })).status);
    expect(statuses.indexOf(429)).toBe(13); // 14 x 90 is the first total above 1,200
  });

  it("a flood of made-up keys does not slow the limiter down", () => {
    let key = "";
    const limit = rateLimit(1, 600, { by: () => key });
    const res = { setHeader() {} } as any;
    const at = performance.now();
    for (let i = 0; i < 200_000; i++) {
      key = `k${i}`;
      limit({} as any, res, () => undefined);
    }
    expect(performance.now() - at).toBeLessThan(3000);
    expect(() => limit({} as any, res, () => undefined)).toThrow("Too many requests");
  });
});
