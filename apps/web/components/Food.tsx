"use client";
import { Clock, Plus, Star, Store } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { get, messageOf, type DishCard, type Menu } from "../lib/api.ts";
import { rupees } from "../lib/format.ts";
import { useShop, type Addable } from "../lib/shop.tsx";
import { Allergens, Dialog, inputClass, Loading, Problem, Spice, VegMark } from "./ui.tsx";

export const Rating = ({ value }: { value: number }) => <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-egg text-egg" aria-hidden /><span className="sr-only">Rated </span>{value.toFixed(1)}</span>;
export const Eta = ({ minutes }: { minutes: number }) => <span className="inline-flex items-center gap-1"><Clock className="size-3.5" aria-hidden />{minutes} min</span>;

export function AddButton({ dish }: { dish: Addable }) {
  const { add } = useShop();
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" disabled={busy} aria-label={`Add ${dish.name} to cart`} onClick={() => { setBusy(true); void add(dish).finally(() => setBusy(false)); }}
      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-brand-50 px-3 font-medium text-brand-700 transition-colors hover:bg-brand-100 disabled:opacity-50">
      <Plus className="size-4" aria-hidden />Add
    </button>
  );
}

type Dish = Omit<DishCard, "restaurant" | "restaurant_id">;
export const DishFacts = ({ dish: d }: { dish: Dish }) => (
  <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted"><Rating value={d.rating} /><Eta minutes={d.eta_minutes} /><Spice level={d.spice_level} /><Allergens list={d.allergens} /></p>
);

/** The dishes Genie recommends, numbered as in its reply, so "the second one" is easy to point at. */
export function DishCards({ cards, openMenu }: { cards: DishCard[]; openMenu: (id: string) => void }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2">
      {cards.map((d, i) => (
        <li key={d.dish_id} className="flex flex-col rounded-2xl border border-line bg-white p-4 shadow-card">
          <div className="flex items-start gap-2">
            <span className="flex h-6 items-center"><VegMark type={d.veg_type} /></span>
            <h3 className="min-w-0 flex-1 font-semibold">{cards.length > 1 && <span className="text-muted">{i + 1}. </span>}{d.name}</h3>
            <span className="font-semibold tabular-nums">{rupees(d.price)}</span>
          </div>
          <button type="button" onClick={() => openMenu(d.restaurant_id)} className="mt-0.5 mb-2 inline-flex items-center gap-1.5 self-start text-left text-brand-700 underline-offset-2 hover:underline"><Store className="size-3.5 shrink-0" aria-hidden />{d.restaurant}</button>
          <div className="mt-auto flex items-end justify-between gap-3"><DishFacts dish={d} /><AddButton dish={d} /></div>
        </li>
      ))}
    </ol>
  );
}

export function MenuDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [find, setFind] = useState("");
  const { user } = useShop();
  const load = useCallback(() => {
    setError(null);
    get<Menu>(`/restaurants/${id}/menu`).then(setMenu, (err) => setError(messageOf(err)));
  }, [id]);
  useEffect(load, [load]);
  const r = menu?.restaurant;
  const dishes = menu?.dishes.filter((d) => d.name.toLowerCase().includes(find.trim().toLowerCase())) ?? [];
  const unsafe = dishes.filter((d) => !d.safe_for_user);
  return (
    <Dialog wide title={r?.name ?? "Menu"} onClose={onClose}>
      {error ? <Problem retry={load}>{error}</Problem> : !menu || !r ? <Loading>Loading the menu</Loading> : (
        <>
          <p className="flex flex-wrap items-center gap-x-3 text-muted"><span>{r.cuisine}</span><Rating value={r.rating} /><span>{r.distance_km} km away</span><span>Hours {r.open_hours}</span></p>
          {r.description && <p className="mt-2">{r.description}</p>}
          {!r.is_open && <div className="mt-3"><Problem>{r.name} is closed right now and cannot take orders.</Problem></div>}
          {r.city !== user.city && <div className="mt-3"><Problem>{r.name} is in {r.city} and cannot deliver to {user.city}.</Problem></div>}
          <input type="search" aria-label="Find a dish on this menu" placeholder="Find a dish on this menu" className={`${inputClass} my-4`} value={find} onChange={(e) => setFind(e.target.value)} />
          <ul className="divide-y divide-line">
            {dishes.filter((d) => d.safe_for_user).map((d) => (
              <li key={d.dish_id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <h3 className="flex items-center gap-2 font-medium"><VegMark type={d.veg_type} />{d.name}</h3>
                  <DishFacts dish={d} />
                </div>
                <span className="font-semibold tabular-nums">{rupees(d.price)}</span>
                {r.is_open && r.city === user.city && <AddButton dish={{ ...d, restaurant: r.name }} />}
              </li>
            ))}
          </ul>
          {!dishes.length && <p className="py-6 text-center text-muted">No dish here matches "{find}".</p>}
          {unsafe.length > 0 && (
            <details className="mt-4 rounded-xl bg-canvas p-3">
              <summary className="font-medium">{unsafe.length} {unsafe.length === 1 ? "dish doesn't" : "dishes don't"} fit your profile</summary>
              <ul className="mt-2 space-y-1.5 text-muted">{unsafe.map((d) => <li key={d.dish_id} className="flex gap-2"><span className="flex h-6 items-center"><VegMark type={d.veg_type} /></span><span>{d.name}: {d.unsafe_reasons.join("; ")}</span></li>)}</ul>
            </details>
          )}
        </>
      )}
    </Dialog>
  );
}
