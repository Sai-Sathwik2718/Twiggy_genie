import { DomainError, type Db, type User } from "@twiggy/core";
import type { NextFunction, Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";

/** session: the website. mcp: an assistant the user connected. eval: automated tests. agent: Genie's own short-lived token. */
export type TokenKind = "session" | "mcp" | "eval" | "agent";
const LIFETIME: Record<TokenKind, number> = { session: 7 * 86400, mcp: 90 * 86400, eval: 7 * 86400, agent: 600 };
const ISSUER = "twiggy";

export interface Auth { user: User; kind: TokenKind; token: string; expiresAt: number }
export const authOf = (res: Response) => res.locals.auth as Auth;

export class Tokens {
  private readonly key: Uint8Array;
  private readonly db: Db;
  constructor(db: Db, secret: string) {
    this.db = db;
    this.key = new TextEncoder().encode(secret);
  }
  issue(user: Pick<User, "id" | "tokenVersion">, kind: TokenKind): Promise<string> {
    return new SignJWT({ kind, ver: user.tokenVersion }).setProtectedHeader({ alg: "HS256" }).setIssuer(ISSUER).setSubject(user.id)
      .setIssuedAt().setExpirationTime(`${LIFETIME[kind]}s`).sign(this.key);
  }
  /** Null for anything but a valid, unexpired, unrevoked token of an existing user. */
  async verify(token: string): Promise<Auth | null> {
    const payload = await jwtVerify(token, this.key, { issuer: ISSUER, algorithms: ["HS256"], requiredClaims: ["sub", "exp"] }).then((r) => r.payload, () => null);
    if (!payload) return null;
    // The user is read every time, so profile changes and revocation take effect at once.
    const user = await this.db.user.findUnique({ where: { id: payload.sub! } });
    if (!user || user.tokenVersion !== payload.ver) return null;
    return { user, kind: payload.kind as TokenKind, token, expiresAt: payload.exp! };
  }
}

const COOKIE = "twiggy_session";
const bearer = (req: Request) => /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? "")?.[1];
/** A browser says when another site caused the request. The cookie does not count then, on top of SameSite. */
const cookie = (req: Request) => (req.headers["sec-fetch-site"] === "cross-site" ? undefined : new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.cookie ?? "")?.[1]);

/** `bearerOnly` is for /mcp: a browser cookie must never authorise a tool call made by another site. */
export function requireAuth(tokens: Tokens, opts: { kinds?: TokenKind[]; bearerOnly?: boolean } = {}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = bearer(req) ?? (opts.bearerOnly ? undefined : cookie(req));
    const auth = token ? await tokens.verify(token) : null;
    if (!auth) {
      if (opts.bearerOnly) res.setHeader("WWW-Authenticate", 'Bearer realm="twiggy", error="invalid_token"');
      throw new DomainError("UNAUTHENTICATED", "Missing, invalid or expired token.", 401);
    }
    if (opts.kinds && !opts.kinds.includes(auth.kind)) throw new DomainError("FORBIDDEN", "This token cannot do that. Sign in on the website.", 403);
    res.locals.auth = auth;
    next();
  };
}

export const setSession = (res: Response, token: string, secure: boolean) =>
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: "lax", secure, maxAge: LIFETIME.session * 1000, path: "/" });
export const clearSession = (res: Response) => res.clearCookie(COOKIE, { path: "/" });

export interface RateLimitOptions {
  /** What is counted. The client's address unless given. */
  by?: (req: Request, res: Response) => string;
  cost?: (req: Request) => number;
}
const MAX_KEYS = 50_000;

/** Fixed window, kept in memory. When the table is full the oldest tenth goes, so a flood of made-up keys cannot fill the memory. */
export function rateLimit(max: number, windowSeconds: number, { by = (req) => req.ip ?? "unknown", cost = () => 1 }: RateLimitOptions = {}) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = by(req, res);
    let h = hits.get(key);
    if (!h || h.reset < now) {
      hits.delete(key); // so that a new window goes to the end of the table
      if (hits.size >= MAX_KEYS) for (const old of [...hits.keys()].slice(0, MAX_KEYS / 10)) hits.delete(old);
      hits.set(key, (h = { n: 0, reset: now + windowSeconds * 1000 }));
    }
    if ((h.n += cost(req)) > max) {
      res.setHeader("Retry-After", Math.ceil((h.reset - now) / 1000));
      throw new DomainError("RATE_LIMITED", "Too many requests. Try again shortly.", 429);
    }
    next();
  };
}
