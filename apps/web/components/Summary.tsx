import type { CartView } from "../lib/api.ts";
import { rupees } from "../lib/format.ts";
import { VegMark } from "./ui.tsx";

/** What the user is about to say yes to. Every number comes from the server's preview. */
export function Summary({ cart, address, notes }: { cart: CartView; address: string; notes: string[] }) {
  return (
    <div>
      <h3 className="font-semibold">{cart.restaurant?.name}</h3>
      <ul className="mt-2 space-y-1.5">
        {cart.items.map((i) => (
          <li key={i.dish_id} className="flex items-start gap-2">
            <span className="flex h-6 items-center"><VegMark type={i.veg_type} /></span>
            <span className="min-w-0 flex-1">{i.quantity} × {i.name}{i.quantity > 1 && <span className="text-muted"> at {rupees(i.unit_price)}</span>}</span>
            <span className="tabular-nums">{rupees(i.line_total)}</span>
          </li>
        ))}
      </ul>
      <Totals cart={cart} />
      <p className="mt-3">Arrives in about {cart.eta_minutes} minutes at {address}.</p>
      {notes.length > 0 && <ul className="mt-2 space-y-1.5">{notes.map((n) => <li key={n} className={n.startsWith("Checked") ? "text-veg" : "rounded-lg bg-egg/10 px-3 py-2"}>{n.replace(/^⚠️ /, "")}</li>)}</ul>}
    </div>
  );
}
export const Totals = ({ cart }: { cart: CartView }) => (
  <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1 border-t border-line pt-3 tabular-nums">
    <dt className="text-muted">Subtotal</dt><dd className="text-right">{rupees(cart.subtotal)}</dd>
    <dt className="text-muted">Delivery</dt><dd className="text-right">{cart.delivery_fee ? rupees(cart.delivery_fee) : "Free"}</dd>
    <dt className="text-lg font-semibold">Total</dt><dd className="text-right text-lg font-semibold">{rupees(cart.total)}</dd>
  </dl>
);
