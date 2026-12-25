"use client";
import { ArrowUp, Check, ChevronDown, Clock3, Flame, Loader2, Salad, ShoppingBag, Square, X } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { rupees } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import type { ChatTurn, Genie, TraceRow } from "../lib/useGenie.ts";
import { DishCards } from "./Food.tsx";
import { OrderCard } from "./Orders.tsx";
import { Summary } from "./Summary.tsx";
import { Button, Loading, Problem } from "./ui.tsx";

const PROMPTS = [
  { icon: Flame, text: "Order something spicy under ₹300" },
  { icon: Clock3, text: "What can arrive in 30 minutes?" },
  { icon: Salad, text: "Show me the best rated dishes near me" },
  { icon: ShoppingBag, text: "What's in my cart?" },
];

export function Chat({ genie, openMenu, browse }: { genie: Genie; openMenu: (id: string) => void; browse: () => void }) {
  const { turns, busy, awaiting, enabled, loading, send } = genie;
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const top = useRef(0);
  // Keeps the newest line in view, unless the user scrolled up to read.
  useEffect(() => {
    const el = scroller.current;
    if (el && follow.current) el.scrollTop = el.scrollHeight;
  }, [turns, busy, awaiting]);
  /** A growing page also leaves the end out of view, so only moving up counts as the user reading back. */
  const onScroll = (el: HTMLDivElement) => {
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 80) follow.current = true;
    else if (el.scrollTop < top.current) follow.current = false;
    top.current = el.scrollTop;
  };
  const say = (text: string) => {
    follow.current = true;
    void send(text);
  };
  return (
    <>
      <div ref={scroller} onScroll={(e) => onScroll(e.currentTarget)} className="min-h-0 flex-1 overflow-y-auto px-4 sm:px-6">
        {loading ? <Loading>Opening the chat</Loading> : !turns.length ? <Welcome enabled={enabled} say={say} browse={browse} /> : (
          <div role="log" aria-label="Chat with Genie" aria-busy={busy} className="mx-auto max-w-3xl space-y-8 py-6">
            {turns.map((t, i) => {
              const last = i === turns.length - 1;
              return <TurnView key={i} turn={t} running={busy && last} ask={last && awaiting && !busy} say={say} openMenu={openMenu} />;
            })}
          </div>
        )}
      </div>
      <Composer genie={genie} say={say} />
    </>
  );
}

function Welcome({ enabled, say, browse }: { enabled: boolean; say: (s: string) => void; browse: () => void }) {
  const { user } = useShop();
  return (
    <div className="mx-auto flex min-h-full max-w-xl flex-col justify-center py-10">
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">What are you hungry for, {user.name.split(" ")[0]}?</h1>
      {enabled ? (
        <>
          <p className="mt-2 text-lg text-muted">Genie checks every dish against your profile and asks before it orders.</p>
          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {PROMPTS.map(({ icon: Icon, text }) => (
              <li key={text}><button type="button" onClick={() => say(text)} className="flex h-full w-full items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-left shadow-card transition-colors hover:border-brand-500"><Icon className="size-4.5 shrink-0 text-brand-600" aria-hidden />{text}</button></li>
            ))}
          </ul>
        </>
      ) : (
        <div className="mt-4 rounded-2xl border border-line bg-white p-5 shadow-card">
          <p className="font-semibold">Genie is switched off on this server</p>
          <p className="mt-1 text-muted">No language model is set up yet. Browsing, your cart, checkout and tracking all work without it.</p>
          <Button look="primary" className="mt-4" onClick={browse}>Browse restaurants</Button>
        </div>
      )}
    </div>
  );
}

function TurnView({ turn: t, running, ask, say, openMenu }: { turn: ChatTurn; running: boolean; ask: boolean; say: (s: string) => void; openMenu: (id: string) => void }) {
  const { orders } = useShop();
  const order = t.order_id ? orders?.find((o) => o.order_id === t.order_id) : undefined;
  // The preview is also written out as text for clients without cards. Here the card replaces that part.
  const text = t.preview ? t.reply.split("**Your order from ")[0]! : t.reply;
  const quiet = running && !t.trace.some((x) => x.ok === undefined);
  return (
    <article className="space-y-3">
      <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-brand-100 px-4 py-2.5 break-words whitespace-pre-wrap">{t.user}</p>
      {t.trace.length > 0 && <Trace rows={t.trace} />}
      {text.trim() && <Rich text={text.trim()} />}
      {quiet && !t.preview && <p className="flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" aria-hidden />Genie is thinking</p>}
      {t.cards && t.cards.length > 0 && <DishCards cards={t.cards} openMenu={openMenu} />}
      {t.preview && (
        <section aria-label="Order preview" className={`rounded-2xl border bg-white p-5 shadow-card ${ask ? "border-brand-500" : "border-line"}`}>
          <Summary cart={t.preview.cart} address={t.preview.delivery_address} notes={t.preview.notes} />
          {ask && <Ask total={t.preview.cart.total} say={say} question="Place this order?" />}
        </section>
      )}
      {ask && !t.preview && <section aria-label="Confirm again" className="rounded-2xl border border-brand-500 bg-white p-5 shadow-card"><Ask say={say} question="Order it anyway?" /></section>}
      {/* Next to the chat on a wide screen, the Orders panel already shows this. */}
      {order && <div className="max-w-md lg:hidden"><OrderCard order={order} /></div>}
      {t.error && <Problem retry={() => say(t.user)}>{t.error}</Problem>}
    </article>
  );
}

/** The buttons send ordinary chat messages. The server holds the confirmation and decides what "yes" refers to. */
const Ask = ({ question, total, say }: { question: string; total?: number; say: (s: string) => void }) => (
  <div className={total === undefined ? "" : "mt-4 border-t border-line pt-4"}>
    <p className="font-semibold">{question}</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <Button look="primary" onClick={() => say("yes")}>{total === undefined ? "Yes, order it" : `Yes, order for ${rupees(total)}`}</Button>
      <Button onClick={() => say("no")}>Not yet</Button>
    </div>
  </div>
);

const shownInput = (input: Record<string, unknown>) => Object.entries(input).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v)}`).join("  ");
function Trace({ rows }: { rows: TraceRow[] }) {
  return (
    <details open className="group rounded-2xl border border-line bg-white">
      <summary className="flex min-h-10 list-none items-center gap-2 px-4 text-muted [&::-webkit-details-marker]:hidden">
        <ChevronDown className="size-4 -rotate-90 transition-transform group-open:rotate-0" aria-hidden />{rows.length} tool {rows.length === 1 ? "call" : "calls"}
      </summary>
      <ol className="divide-y divide-line border-t border-line">
        {rows.map((r) => (
          <li key={r.id} className="flex gap-3 px-4 py-2.5">
            <span className="mt-0.5 shrink-0">
              {r.ok === undefined ? <Loader2 className="size-4 animate-spin text-brand-600" aria-label="Running" /> : r.ok ? <Check className="size-4 text-veg" aria-label="Done" /> : <X className="size-4 text-nonveg" aria-label="Refused or failed" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3"><code className="font-mono text-sm font-semibold">{r.tool}</code>{r.ms !== undefined && <span className="text-sm text-muted tabular-nums">{r.ms} ms</span>}</p>
              {Object.keys(r.input).length > 0 && <p className="font-mono text-sm break-words text-muted">{shownInput(r.input)}</p>}
              {r.ok === undefined ? <p className="text-muted">Waiting for the result</p> : <p className={`break-words ${r.ok ? "" : "text-nonveg"}`}>{r.code && <code className="mr-1.5 font-mono text-sm">{r.code}</code>}{r.summary}</p>}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

/** Bold text and list lines only. Links and HTML from the model stay plain text. */
function Rich({ text }: { text: string }) {
  const bold = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => <Fragment key={i}>{/^\*\*[^*]+\*\*$/.test(p) ? <strong className="font-semibold">{p.slice(2, -2)}</strong> : p}</Fragment>);
  return (
    <div className="space-y-1.5 break-words">
      {text.split("\n").map((line, i) => {
        const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)$/.exec(line);
        if (item) return <p key={i} className="flex gap-2"><span className="min-w-4 shrink-0 text-muted tabular-nums">{item[1] ? `${item[1]}.` : "•"}</span><span>{bold(item[2]!)}</span></p>;
        return line.trim() ? <p key={i}>{bold(line)}</p> : null;
      })}
    </div>
  );
}

function Composer({ genie, say }: { genie: Genie; say: (s: string) => void }) {
  const [text, setText] = useState("");
  const ready = genie.enabled && !genie.busy && !genie.loading && text.trim() !== "";
  const submit = () => {
    if (!ready) return;
    say(text.trim());
    setText("");
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="px-4 pt-2 pb-4 sm:px-6">
      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line bg-white p-2 shadow-card focus-within:border-brand-500">
        <textarea aria-label="Message Genie" rows={1} maxLength={1000} value={text} disabled={!genie.enabled} onChange={(e) => setText(e.target.value)}
          placeholder={genie.enabled ? "Tell Genie what you want to eat" : "Genie is switched off"}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
          className="field-sizing-content max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2.5 py-2 outline-none placeholder:text-muted" />
        {genie.busy ? (
          <button type="button" aria-label="Stop" title="Stop" onClick={genie.stop} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-ink text-white"><Square className="size-4 fill-current" aria-hidden /></button>
        ) : (
          <button type="submit" aria-label="Send" title="Send" disabled={!ready} className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white transition-colors hover:bg-brand-700 disabled:bg-line disabled:text-muted"><ArrowUp className="size-5" aria-hidden /></button>
        )}
      </div>
    </form>
  );
}
