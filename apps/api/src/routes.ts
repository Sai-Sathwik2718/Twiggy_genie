import type { ChatModel } from "@twiggy/agent";
import { AREAS, createEvalUser, logIn, normalizeDiet, publicUser, revokeTokens, signUp, TRACKED_ALLERGENS, updateProfile, type Commerce } from "@twiggy/core";
import { CUISINES, DIETS } from "@twiggy/shared";
import { Router } from "express";
import { z } from "zod";
import { authOf, clearSession, rateLimit, requireAuth, setSession, type Tokens } from "./auth.ts";
import { chatRoutes, openStream } from "./chat.ts";
import type { Config } from "./config.ts";

const profile = z.object({
  diet: z.string().max(30).default("nonveg"),
  allergens: z.array(z.string().max(40)).max(20).default([]),
  city: z.string().max(60).optional(),
  area: z.string().max(60).optional(),
  address: z.string().max(200).optional(),
  budget: z.number().int().positive().max(1_000_000).nullish(),
});
const flag = z.enum(["true", "false"]).transform((v) => v === "true");
const limits = {
  diet: z.string().max(30).transform(normalizeDiet).optional(),
  avoid_allergens: z.string().max(200).transform((s) => s.split(",")).optional(),
};
const search = z.object({
  query: z.string().max(200).optional(), cuisine: z.string().max(60).optional(), city: z.string().max(60).optional(), veg_only: flag.optional(),
  min_price: z.coerce.number().min(0).optional(), max_price: z.coerce.number().positive().optional(), min_rating: z.coerce.number().min(0).max(5).optional(),
  max_eta_minutes: z.coerce.number().positive().optional(), min_spice: z.coerce.number().int().min(0).max(5).optional(),
  max_spice: z.coerce.number().int().min(0).max(5).optional(), sort_by: z.enum(["best", "rating", "price", "eta"]).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional(), ...limits,
});

export function apiRoutes(shop: Commerce, tokens: Tokens, config: Config, model: ChatModel | null): Router {
  const { db } = shop;
  const api = Router();
  const signedIn = requireAuth(tokens);
  // A connected assistant must not be able to loosen the diet or allergens it is held to.
  const accountOwner = requireAuth(tokens, { kinds: ["session", "eval"] });

  /** `client` is the caller's own address as the limits see it, to check TRUST_PROXY after a deployment. */
  api.get("/health", async (req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ ok: true, genie: model !== null, client: req.ip });
  });
  api.get("/meta", (_req, res) => {
    res.json({ diets: DIETS, cuisines: CUISINES, allergens: TRACKED_ALLERGENS, cities: Object.fromEntries(Object.entries(AREAS).map(([city, areas]) => [city, Object.keys(areas)])) });
  });

  // Accounts
  api.post("/eval/token", rateLimit(600, 60), async (req, res) => {
    const user = await createEvalUser(db, profile.parse(req.body ?? {}));
    res.json({ token: await tokens.issue(user, "eval") });
  });
  api.post("/auth/signup", rateLimit(20, 600), async (req, res) => {
    const input = z.object({ email: z.email().max(200), password: z.string().min(8, "use at least 8 characters").max(200), name: z.string().trim().min(1).max(80), profile }).parse(req.body);
    const user = await signUp(db, input);
    setSession(res, await tokens.issue(user, "session"), config.secureCookies);
    res.status(201).json({ user: publicUser(user) });
  });
  // Also per account: a client can fake its address, but not the account it is guessing at.
  const perAccount = rateLimit(20, 600, { by: (req) => String(req.body?.email).trim().toLowerCase().slice(0, 200) });
  api.post("/auth/login", rateLimit(20, 600), perAccount, async (req, res) => {
    const { email, password } = z.object({ email: z.string().max(200), password: z.string().max(200) }).parse(req.body);
    const user = await logIn(db, email, password);
    setSession(res, await tokens.issue(user, "session"), config.secureCookies);
    res.json({ user: publicUser(user) });
  });
  api.post("/auth/logout", (_req, res) => {
    clearSession(res);
    res.json({ ok: true });
  });
  /** Signs out everywhere and disconnects every assistant. */
  api.post("/auth/revoke-all", accountOwner, async (_req, res) => {
    await revokeTokens(db, authOf(res).user.id);
    clearSession(res);
    res.json({ ok: true });
  });
  api.get("/me", signedIn, (_req, res) => void res.json({ user: publicUser(authOf(res).user) }));
  api.put("/me", accountOwner, async (req, res) => void res.json({ user: publicUser(await updateProfile(db, authOf(res).user.id, profile.parse(req.body))) }));
  api.post("/me/mcp-token", accountOwner, async (_req, res) => void res.status(201).json({ token: await tokens.issue(authOf(res).user, "mcp") }));

  // Catalogue and cart
  api.get("/restaurants", signedIn, async (req, res) => void res.json(await shop.search(authOf(res).user, search.parse(req.query))));
  api.get("/restaurants/:id/menu", signedIn, async (req, res) => void res.json(await shop.menu(authOf(res).user, String(req.params.id), z.object(limits).parse(req.query))));
  api.get("/cart", signedIn, async (_req, res) => void res.json(await shop.cart(authOf(res).user)));
  api.delete("/cart", signedIn, async (_req, res) => void res.json(await shop.clear(authOf(res).user)));
  api.post("/cart/items", signedIn, async (req, res) => {
    const input = z.object({ dish_id: z.string().max(20), quantity: z.number().int().min(1).max(50).optional(), replace_cart: z.boolean().optional() }).parse(req.body);
    res.json(await shop.add(authOf(res).user, input));
  });
  api.put("/cart/items/:dishId", signedIn, async (req, res) => {
    const { quantity } = z.object({ quantity: z.number().int().min(0).max(50) }).parse(req.body);
    res.json(await shop.updateItem(authOf(res).user, String(req.params.dishId), quantity));
  });

  // Orders
  api.post("/orders/preview", signedIn, async (_req, res) => void res.json(await shop.preview(authOf(res).user)));
  api.post("/orders", signedIn, async (req, res) => {
    const { confirmation_id } = z.object({ confirmation_id: z.string().max(100) }).parse(req.body);
    const result = await shop.place(authOf(res).user, confirmation_id);
    if (result.placed) return void res.status(201).json(result.order);
    const { placed: _placed, ...next } = result;
    res.status(409).json({ error: { code: "SECOND_CONFIRMATION_REQUIRED", message: `Not ordered yet: ${result.reasons.join(" and ")}. Confirm again.`, ...next } });
  });
  api.get("/orders", signedIn, async (_req, res) => void res.json({ orders: await shop.orders(authOf(res).user) }));
  api.get("/orders/:id", signedIn, async (req, res) => void res.json(await shop.order(authOf(res).user, String(req.params.id))));
  api.post("/orders/:id/cancel", signedIn, async (req, res) => void res.json(await shop.cancel(authOf(res).user, String(req.params.id))));

  api.use("/chat", chatRoutes(shop, tokens, model, config.chatTurnsPerHour));

  /** Live cart and order updates. */
  api.get("/events", signedIn, (_req, res) => {
    const { user, token } = authOf(res);
    const send = openStream(res);
    send("ready", {});
    // Checked before every event, because the token can expire or be revoked while the stream is open.
    let last = Promise.resolve();
    res.on("close", shop.subscribe(user.id, (e) => {
      last = last.then(async () => void ((await tokens.verify(token)) ? send(e.type, e.data) : res.end())).catch(() => void res.end());
    }));
  });
  return api;
}
