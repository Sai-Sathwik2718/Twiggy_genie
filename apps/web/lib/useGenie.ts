"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, get, messageOf, streamChat, type PastTurn, type TraceEntry } from "./api.ts";

export type TraceRow = Pick<TraceEntry, "id" | "tool" | "input"> & Partial<TraceEntry>;
export interface ChatTurn extends Omit<PastTurn, "trace"> { trace: TraceRow[]; error?: string }
export interface Chat { id: string; title: string; updated_at: string }

/** The open conversation is kept in the address bar, so a reload returns to it. */
const remember = (id: string | null) => window.history.replaceState(null, "", id ? `#${id}` : window.location.pathname);

export function useGenie() {
  const [enabled, setEnabled] = useState(true);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [id, setId] = useState<string | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [awaiting, setAwaiting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await get<{ enabled: boolean; conversations: Chat[] }>("/chat");
      setEnabled(r.enabled);
      setChats(r.conversations);
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);
  const show = useCallback((next: string | null, list: ChatTurn[], awaits: boolean) => {
    remember(next);
    setId(next);
    setTurns(list);
    setAwaiting(awaits);
  }, []);
  const open = useCallback(async (next: string) => {
    setLoading(true);
    try {
      const c = await get<{ turns: PastTurn[]; awaiting_confirmation: boolean }>(`/chat/${encodeURIComponent(next)}`);
      show(next, c.turns, c.awaiting_confirmation);
    } catch (err) {
      show(null, [], false);
      if (!(err instanceof ApiError && err.status === 404)) setError(messageOf(err));
    } finally {
      setLoading(false);
    }
  }, [show]);
  useEffect(() => {
    void refresh();
    const last = window.location.hash.slice(1);
    if (last) void open(last);
    return () => running.current?.abort();
  }, [refresh, open]);

  const send = async (message: string) => {
    if (running.current) return;
    const control = (running.current = new AbortController());
    const change = (f: (t: ChatTurn) => Partial<ChatTurn>) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? { ...t, ...f(t) } : t)));
    setBusy(true);
    setAwaiting(false);
    // A failed turn was not saved on the server, so the next message replaces it.
    setTurns((all) => [...all.filter((t) => t.error === undefined), { user: message, reply: "", trace: [] }]);
    try {
      await streamChat(message, id, control.signal, (e) => {
        switch (e.type) {
          case "text": return change((t) => ({ reply: t.reply + e.data.delta }));
          case "tool_start": return change((t) => ({ trace: [...t.trace, e.data] }));
          case "tool_end":
            // A call refused before it ran has no tool_start.
            return change((t) => ({ trace: t.trace.some((x) => x.id === e.data.id) ? t.trace.map((x) => (x.id === e.data.id ? e.data : x)) : [...t.trace, e.data] }));
          case "cards": return change(() => ({ cards: e.data }));
          case "preview": return change(() => ({ preview: e.data }));
          case "order": return change(() => ({ order_id: e.data.order_id }));
          case "done":
            remember(e.data.conversation_id);
            setId(e.data.conversation_id);
            return setAwaiting(e.data.awaiting_confirmation);
          case "error": return change(() => ({ error: e.data.message }));
        }
      });
    } catch (err) {
      const text = control.signal.aborted ? "Stopped. Anything Genie already added is in your cart." : messageOf(err);
      change(() => ({ error: text }));
      if (err instanceof ApiError && err.code === "GENIE_NOT_CONFIGURED") setEnabled(false);
    } finally {
      running.current = null;
      setBusy(false);
      void refresh();
    }
  };
  return { enabled, chats, id, turns, awaiting, busy, loading, error, send, open, refresh, stop: () => running.current?.abort(), fresh: () => show(null, [], false) };
}
export type Genie = ReturnType<typeof useGenie>;
