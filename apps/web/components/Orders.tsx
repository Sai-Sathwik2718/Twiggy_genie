"use client";
import { Check } from "lucide-react";
import { useState } from "react";
import type { OrderView } from "../lib/api.ts";
import { clock, day, isActive, rupees, STAGES } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import { Button } from "./ui.tsx";

export function OrderCard({ order: o }: { order: OrderView }) {
  const { cancel } = useShop();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = isActive(o);
  const reached = STAGES.findIndex((s) => s.status === o.status);
  const at = (status: string) => o.history.find((h) => h.status === status)?.at;
  return (
    <article className="rounded-2xl border border-line bg-white p-4 shadow-card" aria-label={`Order ${o.order_id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="font-semibold">{o.restaurant.name}</h3><p className="text-muted">{o.order_id}, {day(o.placed_at)} {clock(o.placed_at)}</p></div>
        <span className="font-semibold tabular-nums">{rupees(o.total)}</span>
      </div>
      <p className="mt-1 text-muted">{o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}</p>
      {active ? (
        <ol className="mt-3">
          {STAGES.map((s, i) => {
            const done = i < reached, now = i === reached, time = at(s.status);
            return (
              <li key={s.status} aria-current={now ? "step" : undefined} className="relative flex gap-3 pb-3 last:pb-0">
                {i < STAGES.length - 1 && <span aria-hidden className={`absolute top-5 bottom-0 left-2.25 w-0.5 ${done ? "bg-brand-600" : "bg-line"}`} />}
                <span aria-hidden className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 ${done ? "border-brand-600 bg-brand-600 text-white" : now ? "border-brand-600 bg-white" : "border-line bg-white"}`}>
                  {done ? <Check className="size-3" strokeWidth={3} /> : now && <span className="size-2 animate-pulse rounded-full bg-brand-600" />}
                </span>
                <span className={`flex-1 ${now ? "font-semibold" : done ? "" : "text-muted"}`}>{s.label}</span>
                {time && <time className="text-muted" dateTime={time}>{clock(time)}</time>}
              </li>
            );
          })}
        </ol>
      ) : <p className={`mt-2 font-medium ${o.status === "CANCELLED" ? "text-nonveg" : "text-veg"}`}>{o.status === "CANCELLED" ? "Cancelled" : "Delivered"} at {clock(at(o.status) ?? o.placed_at)}</p>}
      {active && <p className="mt-3 text-muted">Estimated {o.eta_minutes} minutes, to {o.delivery_address}</p>}
      {o.can_cancel && (asking ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button look="primary" busy={busy} onClick={() => { setBusy(true); void cancel(o.order_id).finally(() => { setBusy(false); setAsking(false); }); }}>Yes, cancel it</Button>
          <Button onClick={() => setAsking(false)}>Keep it</Button>
        </div>
      ) : <Button className="mt-3" onClick={() => setAsking(true)}>Cancel order</Button>)}
    </article>
  );
}
