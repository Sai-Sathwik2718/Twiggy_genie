import { existsSync } from "node:fs";
import type { LlmConfig } from "@twiggy/agent";
import { WEB_DIR } from "./web.ts";

const number = (name: string, fallback: number) => {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a number, got "${raw}"`);
  return n;
};

export interface Config {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  /** Browser origins allowed to call /api from another domain. The web app is on the same address, so it needs none. */
  corsOrigins: string[];
  secureCookies: boolean;
  /** How many proxies in front of the API add to X-Forwarded-For. 0 ignores that header, because a client can write anything in it. */
  trustProxy: number;
  /** All users together. Keeps a public site from running up the language model's bill. */
  chatTurnsPerHour: number;
  confirmationTtlSeconds: number;
  stageSeconds: number[];
  /** The built web app, or null to serve only /api and /mcp. */
  webDir: string | null;
  /** Null switches Genie off. Everything else still works. */
  llm: LlmConfig | null;
}

function loadLlm(): LlmConfig | null {
  const { LLM_BASE_URL: baseUrl = "", LLM_MODEL: model = "", LLM_API_KEY: apiKey = "" } = process.env;
  // A model on this machine, such as Ollama, needs no key.
  const local = /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(baseUrl);
  if (!baseUrl || !model || (!apiKey && !local)) return null;
  return { baseUrl, model, apiKey, reasoningEffort: process.env.LLM_REASONING_EFFORT || undefined };
}

export function loadConfig(): Config {
  const { DATABASE_URL = "", JWT_SECRET = "" } = process.env;
  if (!DATABASE_URL) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.");
  if (JWT_SECRET.length < 32) throw new Error("JWT_SECRET must be at least 32 characters. Generate one with: openssl rand -base64 48");
  const stageSeconds = (process.env.ORDER_STAGE_SECONDS || "20,40,60,80").split(",").map(Number);
  if (stageSeconds.length !== 4 || stageSeconds.some((s) => !(s > 0))) throw new Error("ORDER_STAGE_SECONDS must be four positive numbers, such as 20,40,60,80");
  return {
    port: number("PORT", 8787), llm: loadLlm(), webDir: existsSync(WEB_DIR) ? WEB_DIR : null, databaseUrl: DATABASE_URL, jwtSecret: JWT_SECRET, stageSeconds,
    corsOrigins: (process.env.CORS_ORIGINS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    secureCookies: process.env.NODE_ENV === "production", confirmationTtlSeconds: number("CONFIRMATION_TTL_SECONDS", 600),
    trustProxy: number("TRUST_PROXY", 0), chatTurnsPerHour: number("CHAT_TURNS_PER_HOUR", 1000),
  };
}
