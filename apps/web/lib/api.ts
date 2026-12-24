import type { DishCard, ShownPreview, TraceEntry, Turn } from "@twiggy/agent";
import type { CartView, Commerce, OrderPreview, OrderView, publicUser } from "@twiggy/core";

// Types only: nothing from the server packages reaches the browser.
export type { CartView, DishCard, OrderPreview, OrderView, ShownPreview, TraceEntry };
export type User = ReturnType<typeof publicUser>;
export type SearchResult = Awaited<ReturnType<Commerce["search"]>>;
export type Menu = Awaited<ReturnType<Commerce["menu"]>>;
export type PastTurn = Omit<Turn, "log">;
export interface Meta { diets: User["diet"][]; allergens: string[]; cuisines: string[]; cities: Record<string, string[]> }
export interface ProfileInput { diet: string; allergens: string[]; city: string; area: string; address: string; budget: number | null }

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: Record<string, unknown>;
  constructor(code: string, message: string, status = 0, details: Record<string, unknown> = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
const LOST = "Can't reach Twiggy right now. Check your connection and try again.";

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, signal, ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new ApiError("OFFLINE", LOST);
  }
  if (res.ok) return res;
  const error = (await res.json().catch(() => null))?.error;
  // Without a JSON error the answer came from the proxy, because the API did not reply.
  if (!error?.code) throw new ApiError("OFFLINE", LOST, res.status);
  if (res.status === 401 && error.code !== "BAD_CREDENTIALS") window.dispatchEvent(new Event("twiggy:signed-out"));
  const { code, message, ...details } = error;
  throw new ApiError(code, message, res.status, details);
}

const json = async <T,>(method: string, path: string, body?: unknown): Promise<T> => (await send(method, path, body)).json();
export const get = <T,>(path: string) => json<T>("GET", path);
export const post = <T,>(path: string, body: unknown = {}) => json<T>("POST", path, body);
export const put = <T,>(path: string, body: unknown) => json<T>("PUT", path, body);
export const del = <T,>(path: string) => json<T>("DELETE", path);

export const messageOf = (err: unknown) => (err instanceof ApiError ? err.message : "Something went wrong. Please try again.");

export interface Usage { prompt_tokens: number; completion_tokens: number }
export type ChatEvent =
  | { type: "text"; data: { delta: string } }
  | { type: "tool_start"; data: { id: string; tool: string; input: Record<string, unknown> } }
  | { type: "tool_end"; data: TraceEntry }
  | { type: "cart"; data: CartView }
  | { type: "cards"; data: DishCard[] }
  | { type: "preview"; data: ShownPreview }
  | { type: "order"; data: OrderView }
  | { type: "done"; data: { conversation_id: string; awaiting_confirmation: boolean; llm_calls: number; tool_calls: number; ms: number; usage: Usage } }
  | { type: "error"; data: { code: string; message: string } };

/** Sends one message and passes on each event as it arrives. EventSource cannot be used: it only sends GET. */
export async function streamChat(message: string, conversationId: string | null, signal: AbortSignal, onEvent: (e: ChatEvent) => void) {
  const res = await send("POST", "/chat", { message, ...(conversationId && { conversation_id: conversationId }) }, signal);
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += value;
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop()!;
      for (const block of blocks) {
        const type = /^event: (.+)$/m.exec(block)?.[1];
        const data = /^data: (.+)$/m.exec(block)?.[1];
        if (!type || !data) continue; // a keep-alive comment
        finished ||= type === "done" || type === "error";
        onEvent({ type, data: JSON.parse(data) } as ChatEvent);
      }
    }
  } catch (err) {
    if (signal.aborted || !(err instanceof TypeError)) throw err;
  }
  if (!finished && !signal.aborted) throw new ApiError("CONNECTION_LOST", "The connection dropped before Genie finished. Check your cart and orders before trying again.");
}
