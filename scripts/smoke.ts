/**
 * Checks a running Twiggy from outside, the way an evaluator would: npm run smoke -- https://your-app.example
 *   --chat     also sends Genie one message, which uses the language model
 *   --limits   also makes 21 wrong logins with made-up addresses, to check TRUST_PROXY. Your address cannot log in for 10 minutes after it.
 * It creates throwaway eval users and one order.
 */
import assert from "node:assert/strict";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { MODEL_DOWN } from "@twiggy/agent";

const [target, ...flags] = process.argv.slice(2);
if (!target) throw new Error("Usage: npm run smoke -- https://your-app.example [--chat] [--limits]");
const url = target.replace(/\/$/, "");
let failed = 0;
async function check(name: string, work: () => Promise<string | void>) {
  const at = Date.now();
  try {
    const note = await work();
    console.log(`ok    ${name} (${Date.now() - at} ms)${note ? `: ${note}` : ""}`);
  } catch (err) {
    failed++;
    console.log(`FAIL  ${name}: ${(err as Error).message.split("\n")[0]}`);
  }
}
/** A sleeping free server needs about a minute to answer the first request. */
const get = (path: string, init: RequestInit = {}) => fetch(url + path, { signal: AbortSignal.timeout(120_000), ...init });
const post = (path: string, body: unknown, headers: Record<string, string> = {}) => get(path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", ...headers } });
const newToken = async (profile: object) => ((await (await post("/api/eval/token", profile)).json()) as { token: string }).token;
async function connect(token: string) {
  const client = new Client({ name: "twiggy-smoke", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<any> => {
    const r: any = await client.callTool({ name, arguments: args });
    return r.isError ? { error: JSON.parse(r.content[0].text).error.code } : r.structuredContent;
  };
  return { client, call };
}

let token = "";
await check("the server and its database answer", async () => {
  const r = await get("/api/health");
  assert.equal(r.status, 200);
  const h = (await r.json()) as { genie: boolean; client: string };
  return `Genie is ${h.genie ? "on" : "OFF (no language model set)"}; it sees your address as ${h.client}`;
});
await check("the web page loads with its security policy", async () => {
  const r = await get("/");
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Twiggy Genie/);
  assert.match(r.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/);
});
await check("POST /api/eval/token gives a token", async () => {
  token = await newToken({ diet: "veg", allergens: ["peanuts"], city: "Hyderabad", budget: 500 });
  assert.ok(token);
});
await check("/mcp refuses calls without a token", async () => assert.equal((await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" })).status, 401));
await check("an MCP client can search, add, preview, order, track and cancel, and nothing without a preview", async () => {
  const { client, call } = await connect(token);
  const { tools } = await client.listTools();
  for (const name of ["search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order"]) assert.ok(tools.some((t) => t.name === name), `no tool ${name}`);
  const found = await call("search_restaurants", { max_price: 300 });
  const dishes = found.restaurants.flatMap((r: any) => r.matching_dishes);
  assert.ok(dishes.length && dishes.every((d: any) => d.veg_type === "veg" && !d.allergens.includes("peanut")), "search returned nothing, or something unsafe");
  await call("add_to_cart", { dish_id: dishes[0].dish_id });
  assert.equal((await call("place_order", { confirmation_id: "made-up" })).error, "INVALID_CONFIRMATION");
  const preview = await call("preview_order");
  const order = await call("place_order", { confirmation_id: preview.confirmation_id });
  assert.equal(order.status, "PLACED");
  assert.equal((await call("track_order", { order_id: order.order_id })).total, preview.cart.total);
  const stranger = await connect(await newToken({ diet: "veg" }));
  assert.equal((await stranger.call("track_order", { order_id: order.order_id })).error, "ORDER_NOT_FOUND");
  await stranger.client.close();
  assert.equal((await call("cancel_order", { order_id: order.order_id })).status, "CANCELLED");
  await client.close();
});
await check("live updates arrive while the stream is open", async () => {
  const stop = new AbortController();
  const events = (await get("/api/events", { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.any([stop.signal, AbortSignal.timeout(20_000)]) })).body!.pipeThrough(new TextDecoderStream()).getReader();
  let text = (await events.read()).value ?? "";
  await get("/api/cart", { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
  while (!text.includes("event: cart")) text += (await events.read()).value ?? "";
  stop.abort();
});
if (flags.includes("--chat")) await check("Genie answers with a stream", async () => {
  const r = await post("/api/chat", { message: "show me some dosas" }, { Authorization: `Bearer ${token}` });
  assert.equal(r.status, 200, `status ${r.status}`);
  const text = await r.text();
  assert.match(text, /event: tool_end/);
  assert.match(text, /event: done/, "the reply did not finish");
  assert.ok(!text.includes(MODEL_DOWN), "the language model did not answer");
});
if (flags.includes("--limits")) await check("made-up addresses do not avoid the login limit", async () => {
  let last = 0;
  for (let i = 0; i < 21; i++) last = (await post("/api/auth/login", { email: `smoke-${i}@example.com`, password: "not a real one" }, { "X-Forwarded-For": `203.0.113.${i}` })).status;
  assert.equal(last, 429, `attempt 21 got ${last}, so TRUST_PROXY is too high`);
});
console.log(failed ? `${failed} failed.` : "All checks passed.");
process.exitCode = failed ? 1 : 0;
