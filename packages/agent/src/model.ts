export interface LlmConfig { baseUrl: string; model: string; apiKey: string; reasoningEffort?: string }

/** Kept exactly as received, unknown fields included: Gemini rejects a request whose tool calls lost their thought signature. */
export interface ToolCall { id: string; type: "function"; function: { name: string; arguments: string }; [extra: string]: unknown }
export type Message =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };
export interface ToolSpec { name: string; description: string; parameters: object }
export interface Usage { prompt_tokens: number; completion_tokens: number }
export interface Reply { text: string; toolCalls: ToolCall[]; usage: Usage }
export interface ChatRequest { messages: Message[]; tools: ToolSpec[]; onText: (delta: string) => void; signal?: AbortSignal }
export interface ChatModel { chat(request: ChatRequest): Promise<Reply> }

export class ModelError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Joins streamed fragments of `arguments`; every other field is set once. */
function mergeCall(into: Record<string, unknown>, delta: Record<string, unknown>) {
  for (const [k, v] of Object.entries(delta)) {
    if (k === "index" || v === null || v === undefined) continue;
    const old = into[k];
    if (isObject(v)) mergeCall((into[k] = isObject(old) ? old : {}) as Record<string, unknown>, v);
    else if (k === "arguments" && typeof old === "string") into[k] = old + String(v);
    else if (v !== "" || old === undefined) into[k] = v;
  }
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((ok, fail) => {
    const t = setTimeout(ok, ms);
    signal?.addEventListener("abort", () => (clearTimeout(t), fail(signal.reason)), { once: true });
  });

/** The longest one model call may take, retries included. */
const TOTAL_MS = 90_000;
/** Limits per minute pass within a minute. Longer ones, such as per day, are not worth waiting for. */
const LONGEST_WAIT_MS = 60_000;

/** Any OpenAI-compatible chat completions endpoint with tool calling: Gemini, Groq, OpenRouter, Ollama. */
export class OpenAiCompatibleModel implements ChatModel {
  private readonly config: LlmConfig;
  private readonly retryMs: number;
  private readonly firstMs: number;
  /** `firstMs` is how long to wait for an answer to begin before trying again. A model on this computer may first have to load. */
  constructor(config: LlmConfig, retryMs = 1000, firstMs = /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(config.baseUrl) ? TOTAL_MS : 25_000) {
    this.config = config;
    this.retryMs = retryMs;
    this.firstMs = firstMs;
  }

  async chat({ messages, tools, onText, signal }: ChatRequest): Promise<Reply> {
    const { baseUrl, model, apiKey, reasoningEffort } = this.config;
    const body = JSON.stringify({
      model, messages, stream: true, stream_options: { include_usage: true },
      ...(tools.length && { tools: tools.map((t) => ({ type: "function", function: t })) }),
      ...(reasoningEffort && { reasoning_effort: reasoningEffort }),
    });
    // One limit for all attempts together, because the user is waiting.
    const limit = AbortSignal.timeout(TOTAL_MS);
    for (let attempt = 0; ; attempt++) {
      const slow = new AbortController();
      const timer = setTimeout(() => slow.abort(new Error(`no answer within ${this.firstMs / 1000} s`)), this.firstMs);
      const both = AbortSignal.any([limit, slow.signal, ...(signal ? [signal] : [])]);
      let problem: string;
      let after = 0;
      try {
        const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
          method: "POST", signal: both, body, headers: { "Content-Type": "application/json", ...(apiKey && { Authorization: `Bearer ${apiKey}` }) },
        });
        clearTimeout(timer);
        if (res.ok) return await this.read(res, onText);
        const answer = await res.text();
        problem = `HTTP ${res.status}: ${answer.replace(/\s+/g, " ").slice(0, 300)}`;
        if (res.status !== 429 && res.status < 500) throw new ModelError(problem);
        // Gemini says how long to wait only in the body: "retryDelay": "5s".
        after = Number(res.headers.get("retry-after") ?? /"retryDelay":\s*"([\d.]+)s"/.exec(answer)?.[1]) * 1000 || 0;
      } catch (err) {
        signal?.throwIfAborted();
        // Once text has been shown, starting again would show it twice.
        if (err instanceof ModelError) throw err;
        problem = err instanceof Error ? err.message : String(err);
      } finally {
        clearTimeout(timer);
      }
      if (attempt >= 2 || limit.aborted || after > LONGEST_WAIT_MS) throw new ModelError(problem);
      await wait(Math.max(after, this.retryMs * 2 ** attempt), signal);
    }
  }

  private async read(res: Response, onText: (delta: string) => void): Promise<Reply> {
    let text = "";
    let usage: Usage = { prompt_tokens: 0, completion_tokens: 0 };
    const calls: Record<string, unknown>[] = [];
    const slots = new Map<unknown, Record<string, unknown>>();
    let finished = false;
    const onEvent = (data: string) => {
      if (data === "[DONE]") return void (finished = true);
      const chunk = JSON.parse(data);
      if (chunk.error) throw new ModelError(String(chunk.error.message ?? "the model reported an error").slice(0, 300));
      if (chunk.usage) {
        const { prompt_tokens = 0, completion_tokens = 0, total_tokens = 0 } = chunk.usage;
        // Thinking is billed as output, but some providers count it only in the total.
        usage = { prompt_tokens, completion_tokens: Math.max(completion_tokens, total_tokens - prompt_tokens) };
      }
      const choice = chunk.choices?.[0];
      if (choice?.finish_reason) finished = true;
      if (choice?.delta?.content) {
        text += choice.delta.content;
        onText(choice.delta.content);
      }
      for (const d of choice?.delta?.tool_calls ?? []) {
        // Some servers send whole calls that all say index 0, so a new id also starts a new call.
        let slot = slots.get(d.index ?? 0);
        if (!slot || (d.id && slot.id && d.id !== slot.id)) {
          calls.push((slot = {}));
          slots.set(d.index ?? 0, slot);
        }
        mergeCall(slot, d);
      }
    };
    try {
      let buffer = "";
      const decoder = new TextDecoder();
      for await (const bytes of res.body!) {
        buffer += decoder.decode(bytes, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop()!;
        for (const line of lines) if (line.startsWith("data:")) onEvent(line.slice(5).trim());
      }
      if (buffer.startsWith("data:")) onEvent(buffer.slice(5).trim());
      if (!finished) throw new Error("the reply was cut off");
    } catch (err) {
      if (text && !(err instanceof ModelError)) throw new ModelError(`stream failed: ${err instanceof Error ? err.message : err}`);
      throw err;
    }
    const toolCalls = calls.filter((c) => isObject(c.function) && c.function.name).map((c, i) => ({ ...c, id: c.id || `call_${Date.now()}_${i}`, type: "function" }) as ToolCall);
    return { text, toolCalls, usage };
  }
}
