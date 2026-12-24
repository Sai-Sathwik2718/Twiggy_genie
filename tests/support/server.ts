import { Client as ClientV2, StreamableHTTPClientTransport as TransportV2 } from "@modelcontextprotocol/client";
import { Client as ClientV1 } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport as TransportV1 } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { ChatModel } from "@twiggy/agent";
import { afterAll, beforeAll } from "vitest";
import { start, type Config } from "../../apps/api/src/index.ts";
import { cloneDb } from "./db.ts";

export const TEST_SECRET = "test-secret-test-secret-test-secret-1234";

/** The real server on a free port with a private database, for the lifetime of one test file. */
export function useServer(overrides: Partial<Config> = {}, model?: ChatModel) {
  const ctx = {} as Awaited<ReturnType<typeof start>>;
  let drop: () => Promise<void>;
  beforeAll(async () => {
    const clone = await cloneDb();
    drop = clone.drop;
    Object.assign(ctx, await start({
      port: 0, databaseUrl: clone.url, jwtSecret: TEST_SECRET, corsOrigins: ["https://web.example"], secureCookies: false,
      confirmationTtlSeconds: 600, stageSeconds: [20, 40, 60, 80], llm: null, ...overrides,
    }, model));
  });
  afterAll(async () => {
    await ctx.stop?.();
    await drop?.();
  });
  return ctx;
}

export async function request(url: string, method: string, path: string, opts: { token?: string; cookie?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const res = await fetch(url + path, {
    method,
    headers: {
      ...(opts.body !== undefined && { "Content-Type": "application/json" }), ...(opts.token && { Authorization: `Bearer ${opts.token}` }),
      ...(opts.cookie && { Cookie: opts.cookie }), ...opts.headers,
    },
    body: opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch { /* not JSON */ }
  return { status: res.status, json, text, headers: res.headers };
}

export const evalToken = async (url: string, profile: object): Promise<string> => (await request(url, "POST", "/api/eval/token", { body: profile })).json.token;

export type ClientKind = "v1" | "v2";
/** Connects with an official SDK client and unwraps results the way an assistant would read them. */
export async function connect(url: string, token: string, kind: ClientKind = "v2") {
  const endpoint = new URL(`${url}/mcp`);
  const requestInit = { headers: { Authorization: `Bearer ${token}` } };
  const client = kind === "v1" ? new ClientV1({ name: "test-v1", version: "1" }) : new ClientV2({ name: "test-v2", version: "1" });
  if (client instanceof ClientV1) await client.connect(new TransportV1(endpoint, { requestInit }));
  else await client.connect(new TransportV2(endpoint, { requestInit }));
  return {
    client,
    close: () => client.close(),
    async call(name: string, args: Record<string, unknown> = {}): Promise<{ ok: boolean; data: any; code?: string; error?: any; text: string }> {
      const res: any = await client.callTool({ name, arguments: args });
      const text = res.content?.[0]?.text ?? "";
      if (!res.isError) return { ok: true, data: res.structuredContent, text };
      let error: any;
      try {
        error = JSON.parse(text).error;
      } catch { /* schema errors are plain text */ }
      return { ok: false, data: null, code: error?.code ?? "INVALID_ARGUMENTS", error, text };
    },
  };
}
