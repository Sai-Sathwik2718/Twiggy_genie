"use client";
import { Minus, PackageOpen, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useState } from "react";
import type { CartView } from "../lib/api.ts";
import { isActive, rupees, toYou } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import type { Panel } from "./App.tsx";
import { OrderCard } from "./Orders.tsx";
import { Totals } from "./Summary.tsx";
import { Button, Empty, IconButton, Loading, Problem, VegMark } from "./ui.tsx";

export function RightPanel({ panel, setPanel, checkout }: { panel: Panel; setPanel: (p: Panel) => void; checkout: () => void }) {
  const { cart, orders, loadError, reload, live } = useShop();
  const active = orders?.filter(isActive).length ?? 0;
  const items = cart?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const tab = (p: Panel, label: string, count: number) => (
    <button type="button" aria-pressed={panel === p} onClick={() => setPanel(p)} className={`min-h-9 flex-1 rounded-lg font-medium ${panel === p ? "bg-white shadow-card" : "text-muted"}`}>
      {label}{count > 0 && <span className="ml-1.5 rounded-full bg-brand-600 px-1.5 text-sm text-white tabular-nums">{count}</span>}
    </button>
  );
  return (
    <>
      <div className="p-3"><div className="flex gap-1 rounded-xl bg-canvas p-1">{tab("cart", "Cart", items)}{tab("orders", "Orders", active)}</div></div>
      {!live && <p role="status" className="px-4 pb-2 text-muted">Live updates paused. Reconnecting.</p>}
      {loadError ? <div className="p-3"><Problem retry={reload}>{loadError}</Problem></div> : !cart || !orders ? <Loading>Loading your cart</Loading>
        : panel === "cart" ? <Cart cart={cart} checkout={checkout} />
        : orders.length ? <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 pt-0">{orders.map((o) => <li key={o.order_id}><OrderCard order={o} /></li>)}</ul>
        : <Empty icon={PackageOpen} title="No orders yet">Orders you place are tracked here.</Empty>}
    </>
  );
}

function Cart({ cart, checkout }: { cart: CartView; checkout: () => void }) {
  const { setQuantity, clear } = useShop();
  const [busy, setBusy] = useState<string | null>(null);
  const change = (id: string, n: number) => {
    setBusy(id);
    void setQuantity(id, n).finally(() => setBusy(null));
  };
  if (!cart.items.length) return <Empty icon={ShoppingBag} title="Your cart is empty">Ask Genie for something, or browse restaurants.</Empty>;
  return (
    <>
      <div className="flex items-center justify-between px-4"><h2 className="font-semibold">{cart.restaurant?.name}</h2><IconButton icon={Trash2} label="Empty the cart" onClick={() => void clear()} /></div>
      <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-4">
        {cart.items.map((i) => (
          <li key={i.dish_id} className="py-3">
            <div className="flex items-start gap-2"><span className="flex h-6 items-center"><VegMark type={i.veg_type} /></span><p className="min-w-0 flex-1 font-medium">{i.name}</p><span className="tabular-nums">{rupees(i.line_total)}</span></div>
            <div className="mt-1.5 flex items-center gap-1 pl-5">
              <IconButton icon={i.quantity === 1 ? Trash2 : Minus} label={i.quantity === 1 ? `Remove ${i.name}` : `One less ${i.name}`} disabled={busy === i.dish_id} onClick={() => change(i.dish_id, i.quantity - 1)} />
              <span className="w-6 text-center font-medium tabular-nums" aria-label={`${i.quantity} of ${i.name}`}>{i.quantity}</span>
              <IconButton icon={Plus} label={`One more ${i.name}`} disabled={busy === i.dish_id} onClick={() => change(i.dish_id, i.quantity + 1)} />
              {i.quantity > 1 && <span className="ml-1 text-muted">{rupees(i.unit_price)} each</span>}
            </div>
          </li>
        ))}
      </ul>
      <div className="border-t border-line p-4">
        {cart.warnings.map((w) => <p key={w} className="mb-2 rounded-lg bg-egg/10 px-3 py-2">{toYou(w)}</p>)}
        <Totals cart={cart} />
        <p className="mt-1 text-muted">About {cart.eta_minutes} minutes to your door{cart.budget !== null && cart.total <= cart.budget && `, ${rupees(cart.budget - cart.total)} left in your budget`}</p>
        <Button look="primary" className="mt-3 w-full" onClick={checkout}>Check out</Button>
      </div>
    </>
  );
}
