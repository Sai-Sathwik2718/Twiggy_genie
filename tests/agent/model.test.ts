import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ModelError, OpenAiCompatibleModel } from "@twiggy/agent";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { useServer, evalToken } from "../support/server.ts";
import { chat } from "../support/genie.ts";

/** A local HTTP server that answers in the OpenAI streaming format. */
let server: Server;
let base = "";
let answers: { status?: number; headers?: Record<string, string>; lines?: unknown[]; body?: string; cut?: boolean; silent?: boolean }[] = [];
let bodies: any[] = [];
beforeAll(async () => {
  server = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    bodies.push({ auth: req.headers.authorization, ...JSON.parse(raw) });
    const a = answers.shift() ?? { status: 500 };
    if (a.silent) return;
    res.writeHead(a.status ?? 200, a.headers);
    if (a.body) return void res.end(a.body);
    const out = Buffer.from((a.lines ?? []).map((l) => `data: ${JSON.stringify(l)}\n\n`).join("") + (a.cut ? "" : "data: [DONE]\n\n"));
    // Odd sizes split characters and events across packets.
    for (let i = 0; i < out.length; i += 7) res.write(out.subarray(i, i + 7));
    res.end();
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => void (server.closeAllConnections(), server.close()));
beforeEach(() => void ((answers = []), (bodies = [])));

const ask = async (firstMs?: number) => {
  let shown = "";
  const reply = await new OpenAiCompatibleModel({ baseUrl: base, model: "m", apiKey: "k", reasoningEffort: "low" }, 5, firstMs).chat({
    messages: [{ role: "user", content: "hi" }], tools: [{ name: "t", description: "d", parameters: { type: "object" } }], onText: (d) => (shown += d),
  });
  return { ...reply, shown };
};
const delta = (d: object, finish_reason: string | null = null) => ({ choices: [{ delta: d, finish_reason }] });

it("counts thinking tokens that appear only in the total", async () => {
  answers = [{ lines: [delta({ content: "hi" }, "stop"), { choices: [], usage: { prompt_tokens: 100, completion_tokens: 5, total_tokens: 145 } }] }];
  expect((await ask()).usage).toEqual({ prompt_tokens: 100, completion_tokens: 45 });
});
it("tries again when an answer does not begin in time, and gives up after three attempts", async () => {
  answers = [{ silent: true }, { lines: [delta({ content: "here" }, "stop")] }];
  expect((await ask(700)).text).toBe("here");
  answers = [{ silent: true }, { silent: true }, { silent: true }];
  await expect(ask(700)).rejects.toThrow("no answer within 0.7 s");
  expect(bodies).toHaveLength(5);
});
it("streams text and reads usage", async () => {
  answers = [{ lines: [delta({ content: "₹120 " }), delta({ content: "डोसा" }, "stop"), { choices: [], usage: { prompt_tokens: 9, completion_tokens: 4 } }] }];
  expect(await ask()).toMatchObject({ text: "₹120 डोसा", shown: "₹120 डोसा", usage: { prompt_tokens: 9, completion_tokens: 4 }, toolCalls: [] });
  expect(bodies[0]).toMatchObject({ auth: "Bearer k", model: "m", stream: true, stream_options: { include_usage: true }, reasoning_effort: "low", tools: [{ type: "function", function: { name: "t" } }] });
});
it("joins tool calls and keeps provider fields such as thought signatures", async () => {
  answers = [{ lines: [
    delta({ tool_calls: [{ index: 0, id: "a", type: "function", function: { name: "x", arguments: '{"q":' }, extra_content: { google: { thought_signature: "SIG==" } } }] }),
    delta({ tool_calls: [{ index: 0, function: { arguments: '"dosa"}' } }] }),
    delta({ tool_calls: [{ index: 0, id: "b", type: "function", function: { name: "y", arguments: "{}" } }] }, "tool_calls"),
  ] }];
  expect((await ask()).toolCalls).toEqual([
    { id: "a", type: "function", function: { name: "x", arguments: '{"q":"dosa"}' }, extra_content: { google: { thought_signature: "SIG==" } } },
    { id: "b", type: "function", function: { name: "y", arguments: "{}" } },
  ]);
});
it("waits as long as Gemini asks in the body of the answer, but not for a daily limit", async () => {
  const limited = (delay: string) => ({ status: 429, body: JSON.stringify([{ error: { code: 429, details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: delay }] } }], null, 2) });
  answers = [limited("0.6s"), { lines: [delta({ content: "ok" }, "stop")] }];
  const began = Date.now();
  expect((await ask()).text).toBe("ok");
  expect(Date.now() - began).toBeGreaterThanOrEqual(590);
  answers = [limited("30000s")];
  await expect(ask()).rejects.toThrow("HTTP 429");
});
it("retries a busy or broken provider, but not a bad request or a half-shown answer", async () => {
  const good = { lines: [delta({ content: "ok" }, "stop")] };
  answers = [{ status: 429, headers: { "Retry-After": "0" } }, { lines: [], cut: true }, good];
  expect((await ask()).text).toBe("ok");
  expect(bodies).toHaveLength(3);
  for (const bad of [{ status: 400 }, { lines: [delta({ content: "half" })], cut: true }, { status: 429, headers: { "Retry-After": "3600" } }]) {
    answers = [bad, good];
    bodies = [];
    await expect(ask()).rejects.toBeInstanceOf(ModelError);
    expect(bodies).toHaveLength(1);
  }
});

const off = useServer();
it("says so when no model is configured", async () => {
  const r = await chat(off.url, await evalToken(off.url, { diet: "veg" }), "hi");
  expect([r.status, r.error.code]).toEqual([503, "GENIE_NOT_CONFIGURED"]);
});
