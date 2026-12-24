import { connectTwiggy, newConversation, runTurn, type ChatModel, type Conversation, type Turn } from "@twiggy/agent";
import { DomainError, type Commerce } from "@twiggy/core";
import { Router, type Response } from "express";
import { z } from "zod";
import { authOf, rateLimit, requireAuth, type Tokens } from "./auth.ts";

/** Opens a Server-Sent Events response and returns a function that sends one event. */
export function openStream(res: Response) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
  res.on("close", () => clearInterval(ping));
  return (event: string, data: unknown) => {
    if (!res.writableEnded && !res.destroyed) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
}

const chat = z.object({ message: z.string().trim().min(1).max(1000), conversation_id: z.uuid().optional() });
/** Leaves out the model's log and the stored confirmation id. */
const publicTurn = ({ log: _log, ...turn }: Turn) => turn;

export function chatRoutes(shop: Commerce, tokens: Tokens, model: ChatModel | null, turnsPerHour: number): Router {
  const { conversation: table } = shop.db;
  const router = Router();
  // Not for connected assistants: they bring their own model and use /mcp.
  const allowed = requireAuth(tokens, { kinds: ["session", "eval"] });
  const busy = new Set<string>();

  router.get("/", allowed, async (_req, res) => {
    const rows = await table.findMany({ where: { userId: authOf(res).user.id }, orderBy: { updatedAt: "desc" }, take: 30 });
    res.json({ enabled: model !== null, conversations: rows.map((r) => ({ id: r.id, title: (r.messages as unknown as Turn[])[0]?.user.slice(0, 80) ?? "", updated_at: r.updatedAt.toISOString() })) });
  });
  router.get("/:id", allowed, async (req, res) => {
    const row = await table.findFirst({ where: { id: String(req.params.id), userId: authOf(res).user.id } });
    if (!row) throw new DomainError("CONVERSATION_NOT_FOUND", "No such conversation.", 404);
    res.json({ id: row.id, awaiting_confirmation: (row.state as unknown as Conversation["state"]).pending !== null, turns: (row.messages as unknown as Turn[]).map(publicTurn) });
  });

  const perUser = rateLimit(30, 60, { by: (_req, res) => authOf(res).user.id });
  const everyone = rateLimit(turnsPerHour, 3600, { by: () => "everyone" });
  router.post("/", rateLimit(120, 60), allowed, perUser, everyone, async (req, res) => {
    const { message, conversation_id } = chat.parse(req.body);
    const { user } = authOf(res);
    if (!model) throw new DomainError("GENIE_NOT_CONFIGURED", "Genie needs a language model. Set LLM_API_KEY in .env and restart.", 503);
    const row = conversation_id ? await table.findFirst({ where: { id: conversation_id, userId: user.id } }) : null;
    if (conversation_id && !row) throw new DomainError("CONVERSATION_NOT_FOUND", "No such conversation.", 404);
    if (busy.has(user.id)) throw new DomainError("BUSY", "Genie is still answering your last message.", 409);
    busy.add(user.id);

    const conversation: Conversation = row ? { state: row.state as unknown as Conversation["state"], turns: row.messages as unknown as Turn[] } : newConversation();
    const save = (c: Conversation) => {
      const data = { state: c.state as unknown as object, messages: c.turns as unknown as object };
      return row ? table.update({ where: { id: row.id }, data }) : table.create({ data: { ...data, userId: user.id } });
    };
    const send = openStream(res);
    const gone = new AbortController();
    res.on("close", () => gone.abort(new Error("the browser disconnected")));
    let twiggy: Awaited<ReturnType<typeof connectTwiggy>> | undefined;
    try {
      twiggy = await connectTwiggy(`http://127.0.0.1:${req.socket.localPort}/mcp`, await tokens.issue(user, "agent"));
      const { conversation: next, stats } = await runTurn({ message, conversation, user, model, twiggy, signal: gone.signal, emit: (e) => send(e.type, e.data) });
      const saved = await save(next);
      send("done", { conversation_id: saved.id, awaiting_confirmation: next.state.pending !== null, ...stats });
    } catch (err) {
      // An unfinished turn must not leave an older preview open to a later "yes".
      if (row) await save({ ...conversation, state: { ...conversation.state, pending: null } }).catch(console.error);
      if (!gone.signal.aborted) {
        console.error("chat turn failed:", err);
        send("error", { code: "INTERNAL", message: "Something went wrong on our side. Check your cart and orders before trying again." });
      }
    } finally {
      busy.delete(user.id);
      await twiggy?.close().catch(() => undefined);
      res.end();
    }
  });
  return router;
}
