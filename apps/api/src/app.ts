import { OpenAiCompatibleModel, type ChatModel } from "@twiggy/agent";
import { Commerce, DomainError, type Db } from "@twiggy/core";
import { createMcpEndpoint } from "@twiggy/mcp-server";
import express, { type ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { authOf, rateLimit, requireAuth, Tokens } from "./auth.ts";
import type { Config } from "./config.ts";
import { apiRoutes } from "./routes.ts";

const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof DomainError) return void res.status(err.status).json({ error: { code: err.code, message: err.message, ...err.details } });
  if (err instanceof ZodError) {
    const issue = err.issues[0]!;
    return void res.status(400).json({ error: { code: "INVALID_INPUT", message: `${issue.path.join(".") || "body"}: ${issue.message}` } });
  }
  if (err?.type === "entity.parse.failed" || err?.type === "entity.too.large")
    return void res.status(err.status).json({ error: { code: "INVALID_BODY", message: "The body must be valid JSON under 1 MB." } });
  console.error(err); // details stay in the server log
  res.status(500).json({ error: { code: "INTERNAL", message: "Something went wrong on our side." } });
};

/** `model` replaces the configured language model, for tests. */
export function createApp(db: Db, config: Config, model: ChatModel | null = config.llm ? new OpenAiCompatibleModel(config.llm) : null) {
  const shop = new Commerce(db, config);
  const tokens = new Tokens(db, config.jwtSecret);
  const app = express();
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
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
  app.use(express.json({ limit: "1mb" }));

  const mcp = createMcpEndpoint(shop);
  app.all("/mcp", rateLimit(1200, 60), requireAuth(tokens, { bearerOnly: true }), (req, res) => mcp(req, res, authOf(res)));
  app.use("/api", apiRoutes(shop, tokens, config, model));
  app.use(() => {
    throw new DomainError("NOT_FOUND", "No such endpoint.", 404);
  });
  app.use(errorHandler);
  return { app, shop, tokens };
}
