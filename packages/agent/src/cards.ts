import type { ToolResult } from "./twiggy.ts";

/** A dish the user can add with one tap. Always copied from a tool result. */
export interface DishCard {
  dish_id: string; name: string; price: number; veg_type: "veg" | "egg" | "nonveg"; spice_level: number; allergens: string[]; rating: number; eta_minutes: number;
  restaurant_id: string; restaurant: string;
}

export function dishesIn(tool: string, r: ToolResult): DishCard[] {
  if (!r.ok) return [];
  const card = (d: any, x: any): DishCard => ({
    dish_id: d.dish_id, name: d.name, price: d.price, veg_type: d.veg_type, spice_level: d.spice_level, allergens: d.allergens, rating: d.rating, eta_minutes: d.eta_minutes,
    restaurant_id: x.restaurant_id, restaurant: x.name,
  });
  if (tool === "search_restaurants") return r.data.restaurants.flatMap((x: any) => x.matching_dishes.map((d: any) => card(d, x)));
  if (tool === "get_menu" && r.data.restaurant.is_open) return r.data.dishes.filter((d: any) => d.safe_for_user).map((d: any) => card(d, r.data.restaurant));
  return [];
}

/** The dishes a reply names, in the order it names them, so that "the second one" is also the second card. */
export function cardsFor(reply: string, dishes: DishCard[]): DishCard[] {
  const picked = new Map<string, DishCard>();
  for (const line of reply.toLowerCase().split("\n")) {
    const fit = (d: DishCard) => d.name.length + (line.includes(d.restaurant.toLowerCase()) ? 100 : 0) + (new RegExp(`(?<!\\d)${d.price}(?!\\d)`).test(line.replaceAll(",", "")) ? 50 : 0);
    const best = dishes.filter((d) => !picked.has(d.dish_id) && line.includes(d.name.toLowerCase())).sort((a, b) => fit(b) - fit(a))[0];
    if (best) picked.set(best.dish_id, best);
  }
  return [...picked.values()].slice(0, 6);
}
