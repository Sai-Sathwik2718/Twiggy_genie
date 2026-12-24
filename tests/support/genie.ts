import type { ChatModel, ChatRequest, Reply } from "@twiggy/agent";

type Step = { text?: string; calls?: [string, unknown][]; fail?: Error };
/**
 * Stands in for the language model in tests, so that each rule can be tested against any
 * model behaviour, including bad behaviour. Everything else in these tests is real.
 */
export class ScriptedModel implements ChatModel {
  requests: ChatRequest[] = [];
  private steps: (Step | ((r: ChatRequest) => Step))[] = [];
  script(...steps: (Step | ((r: ChatRequest) => Step))[]) {
    this.steps = steps;
    this.requests = [];
  }
  get left() {
    return this.steps.length;
  }
  async chat(r: ChatRequest): Promise<Reply> {
    this.requests.push(structuredClone({ messages: r.messages, tools: r.tools }) as ChatRequest);
    const next = this.steps.shift();
    if (!next) throw new Error("the test script has no more replies");
    const s = typeof next === "function" ? next(r) : next;
    if (s.fail) throw s.fail;
    for (const part of (s.text ?? "").match(/.{1,12}/gs) ?? []) r.onText(part);
    return {
      text: s.text ?? "", usage: { prompt_tokens: 100, completion_tokens: 10 },
      toolCalls: (s.calls ?? []).map(([name, args], i) => ({ id: `t${this.requests.length}_${i}`, type: "function", function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) } })),
    };
  }
}

export interface ChatResult { status: number; text: string; events: { type: string; data: any }[]; done: any; error: any; of: (type: string) => any[]; raw: string; /** Until the first words of the reply arrived. */ firstTextMs?: number }
/** Sends one chat message and collects the whole event stream. */
export async function chat(url: string, token: string, message: string, conversation_id?: string): Promise<ChatResult> {
  const at = Date.now();
  const res = await fetch(`${url}/api/chat`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ message, conversation_id }) });
  let raw = "";
  let firstTextMs: number | undefined;
  const decoder = new TextDecoder();
  for await (const bytes of res.body!) {
    raw += decoder.decode(bytes, { stream: true });
    if (firstTextMs === undefined && raw.includes("event: text\n")) firstTextMs = Date.now() - at;
  }
  if (!res.headers.get("content-type")?.startsWith("text/event-stream")) return { status: res.status, text: "", events: [], done: null, error: JSON.parse(raw).error, of: () => [], raw };
  const events = raw.split("\n\n").flatMap((block) => {
    const type = /^event: (.+)$/m.exec(block)?.[1];
    return type ? [{ type, data: JSON.parse(/^data: (.+)$/m.exec(block)![1]!) }] : [];
  });
  const of = (type: string) => events.filter((e) => e.type === type).map((e) => e.data);
  return { status: res.status, raw, firstTextMs, events, of, text: of("text").map((d) => d.delta).join(""), done: of("done")[0], error: of("error")[0] };
}
