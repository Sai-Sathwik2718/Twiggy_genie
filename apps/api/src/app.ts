import { OpenAiCompatibleModel, type ChatModel } from "@twiggy/agent";
import { Commerce, DomainError, type Db } from "@twiggy/core";
import { createMcpEndpoint } from "@twiggy/mcp-server";
import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { authOf, rateLimit, requireAuth, Tokens } from "./auth.ts";
import type { Config } from "./config.ts";
import { apiRoutes } from "./routes.ts";
import { webApp } from "./web.ts";

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof DomainError) return void res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.details } });
  if (err instanceof ZodError) {
    const issue = err.issues[0]!;
    return void res.status(400).json({ error: { code: "INVALID_INPUT", message: `${issue.path.join(".") || "body"}: ${issue.message}` } });
  }
  // Raised by Express itself: broken JSON, too large, or an encoding it does not know.
  if (err?.status >= 400 && err.status < 500) return void res.status(err.status).json({ error: { code: "INVALID_BODY", message: "The body must be valid UTF-8 JSON under 1 MB." } });
  console.error(err); // details stay in the server log
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong on our side." } });
};

/** Postgres cannot store a null byte, so no text with one goes any further. The same goes for half a surrogate pair. */
const isClean = (s: string) => !s.includes("\0") && s.isWellFormed();
const cleanText = (_key: string, value: unknown) => {
  if (typeof value === "string" && !isClean(value)) throw new SyntaxError("unusable text");
  return value;
};
function isCleanUrl(url: string) {
  const [path, query = ""] = url.split("?", 2);
  try {
    return isClean(decodeURIComponent(path!)) && !/%00/.test(query);
  } catch {
    return false;
  }
}

/** `model` replaces the configured language model, for tests. */
export function createApp(db: Db, config: Config, model: ChatModel | null = config.llm ? new OpenAiCompatibleModel(config.llm) : null) {
  const shop = new Commerce(db, config);
  const tokens = new Tokens(db, config.jwtSecret);
  const app = express();
  app.set("trust proxy", config.trustProxy);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");
    if (config.secureCookies) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    if (!isCleanUrl(req.url)) throw new DomainError("INVALID_URL", "The address is not valid.");
    const origin = req.headers.origin;
    // /mcp accepts only bearer tokens, never cookies, so any origin may call it. /api needs an allowed origin.
    const isMcp = req.path === "/mcp";
    if (origin && (isMcp || config.corsOrigins.includes(origin))) {
      res.setHeader("Access-Control-Allow-Origin", isMcp ? "*" : origin);
      res.setHeader("Vary", "Origin");
      if (!isMcp) res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id, Mcp-Protocol-Version, Retry-After");
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] ?? "Authorization, Content-Type");
        return void res.sendStatus(204);
      }
    }
    next();
  });
  app.use(express.json({ limit: "1mb", reviver: cleanText }));

  const mcp = createMcpEndpoint(shop);
  app.all("/mcp", rateLimit(1200, 60, { cost: (req) => (Array.isArray(req.body) ? req.body.length : 1) }), requireAuth(tokens, { bearerOnly: true }), (req, res) => mcp(req, res, authOf(res)));
  app.use("/api", apiRoutes(shop, tokens, config, model));
  const web = config.webDir && webApp(config.webDir);
  if (web) app.use(web);
  app.use(() => {
    throw new DomainError("NOT_FOUND", "No such endpoint.", 404);
  });
  app.use(errorHandler);
  return { app, shop, tokens };
}
