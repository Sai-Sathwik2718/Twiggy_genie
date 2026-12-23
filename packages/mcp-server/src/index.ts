import type { IncomingMessage, ServerResponse } from "node:http";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { Commerce, User } from "@twiggy/core";
import { buildMcpServer } from "./tools.ts";

export interface McpCaller { user: User; token: string; expiresAt: number }

/**
 * Streamable HTTP, stateless: every request carries its own bearer token and gets its own
 * server object, so no state can leak between users and any instance can answer any request.
 * The caller must already have verified the token.
 */
export function createMcpEndpoint(shop: Commerce) {
  const handle = toNodeHandler(createMcpHandler(({ authInfo }) => buildMcpServer(shop, authInfo!.extra!.user as User)));
  return (req: IncomingMessage & { body?: unknown }, res: ServerResponse, caller: McpCaller) => {
    const auth = { token: caller.token, clientId: caller.user.id, scopes: [], expiresAt: caller.expiresAt, extra: { user: caller.user } };
    return handle(Object.assign(req, { auth }), res, req.body);
  };
}
