"use client";
import { Search, UtensilsCrossed } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { get, messageOf, type SearchResult } from "../lib/api.ts";
import { rupees } from "../lib/format.ts";
import { useShop } from "../lib/shop.tsx";
import { AddButton, Eta, Rating } from "./Food.tsx";
import { Button, Empty, inputClass, Loading, Problem, Spice, VegMark } from "./ui.tsx";

const LEFT_OUT: Record<string, string> = {
  allergen: "contain something you avoid", diet: "don't fit your diet", restaurant_closed: "are at restaurants that are closed", over_price: "cost more than your limit",
  not_spicy_enough: "are not spicy enough", too_spicy: "are too spicy", too_slow: "would take too long", low_rating: "are at lower-rated restaurants", under_price: "cost less than your minimum",
};
const NONE = { query: "", cuisine: "", max_price: "", sort_by: "best" };

export function Browse({ openMenu }: { openMenu: (id: string) => void }) {
  const { user, meta } = useShop();
  const [form, setForm] = useState(NONE);
  const [filters, setFilters] = useState(NONE);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let current = true;
    setResult(null);
    setError(null);
    const q = new URLSearchParams({ ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v.trim())), limit: "20" });
    get<SearchResult>(`/restaurants?${q}`).then((r) => current && setResult(r), (err) => current && setError(messageOf(err)));
    return () => void (current = false);
  }, [filters, user, again]);

  const set = (part: Partial<typeof NONE>, now = false) => {
    const next = { ...form, ...part };
    setForm(next);
    if (now) setFilters(next);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setFilters({ ...form });
  };
  const excluded = Object.entries(result?.excluded ?? {});
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-semibold tracking-tight">Restaurants in {user.city}</h1>
        <form onSubmit={submit} className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
          <div className="col-span-2 flex gap-2 sm:col-span-3">
            <input type="search" aria-label="Dish or restaurant" placeholder="Dish or restaurant" maxLength={200} className={inputClass} value={form.query} onChange={(e) => set({ query: e.target.value })} />
            <Button type="submit" look="primary"><Search className="size-4" aria-hidden />Search</Button>
          </div>
          <select aria-label="Cuisine" className={inputClass} value={form.cuisine} onChange={(e) => set({ cuisine: e.target.value }, true)}><option value="">All cuisines</option>{meta.cuisines.map((c) => <option key={c}>{c}</option>)}</select>
          <select aria-label="Sort by" className={inputClass} value={form.sort_by} onChange={(e) => set({ sort_by: e.target.value }, true)}><option value="best">Best match</option><option value="rating">Highest rated</option><option value="price">Lowest price</option><option value="eta">Fastest</option></select>
          <select aria-label="Price limit per dish" className={`${inputClass} col-span-2 sm:col-span-1`} value={form.max_price} onChange={(e) => set({ max_price: e.target.value }, true)}><option value="">Any price</option>{[150, 300, 500].map((n) => <option key={n} value={n}>Under {rupees(n)}</option>)}</select>
        </form>

        {error ? <div className="mt-6"><Problem retry={() => setAgain((n) => n + 1)}>{error}</Problem></div> : !result ? <Loading>Looking around {user.city}</Loading> : (
          <>
            {result.restaurants.length === 0 ? (
              <Empty icon={UtensilsCrossed} title="Nothing here fits">{excluded.length ? `Some dishes matched, but they ${excluded.map(([k]) => LEFT_OUT[k] ?? k).join(", or ")}.` : `No restaurant in ${user.city} sells this. Try another dish or cuisine.`}</Empty>
            ) : <p className="mt-5 mb-3 text-muted">{result.total_restaurants} open {result.total_restaurants === 1 ? "restaurant has" : "restaurants have"} dishes that fit you{result.total_restaurants > result.restaurants.length && `, the first ${result.restaurants.length} are shown`}</p>}
            <ul className="space-y-4">
              {result.restaurants.map((r) => (
                <li key={r.restaurant_id} className="rounded-2xl border border-line bg-white p-4 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold">{r.name}</h2>
                      <p className="flex flex-wrap gap-x-3 text-muted"><span>{r.cuisine}</span><Rating value={r.rating} /><span>{r.distance_km} km</span></p>
                    </div>
                    <Button onClick={() => openMenu(r.restaurant_id)}>Full menu</Button>
                  </div>
                  <ul className="mt-2 divide-y divide-line">
                    {r.matching_dishes.slice(0, 3).map((d) => (
                      <li key={d.dish_id} className="flex items-center gap-3 py-2.5">
                        <VegMark type={d.veg_type} />
                        <div className="min-w-0 flex-1"><p className="font-medium">{d.name}</p><p className="flex flex-wrap gap-x-3 text-muted"><Eta minutes={d.eta_minutes} /><Spice level={d.spice_level} /></p></div>
                        <span className="font-semibold tabular-nums">{rupees(d.price)}</span>
                        <AddButton dish={{ ...d, restaurant: r.name }} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
            {result.restaurants.length > 0 && excluded.length > 0 && (
              <details className="mt-5 text-muted"><summary>{excluded.reduce((n, [, c]) => n + c, 0)} dishes were left out</summary><ul className="mt-1 list-disc pl-5">{excluded.map(([k, n]) => <li key={k}>{n} {LEFT_OUT[k] ?? k}</li>)}</ul></details>
            )}
          </>
        )}
      </div>
    </div>
  );
}
