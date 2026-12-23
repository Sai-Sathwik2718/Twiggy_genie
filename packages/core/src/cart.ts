import { createHash } from "node:crypto";
import type { Db } from "./db.ts";
import { DomainError } from "./errors.ts";
import type { Dish, Prisma, Restaurant } from "./generated/client.ts";
import { travelMinutes } from "./geo.ts";
import { untrackedAllergens } from "./safety/allergens.ts";
import { assertAllowed, combineLimits, type RequestLimits } from "./safety/guardrails.ts";
import type { User } from "./users.ts";

export type Tx = Prisma.TransactionClient;
export const MAX_QUANTITY = 50;
/** Free delivery, so "under ₹300" means what the user pays. Shown explicitly rather than left out. */
export const DELIVERY_FEE = 0;

export interface LoadedCart { restaurant: Restaurant | null; items: { dish: Dish; quantity: number }[] }

export async function loadCart(tx: Tx | Db, userId: string): Promise<LoadedCart> {
  const cart = await tx.cart.findUnique({
    where: { userId }, include: { restaurant: true, items: { include: { dish: true }, orderBy: [{ addedAt: "asc" }, { dishId: "asc" }] } },
  });
  return cart?.items.length ? { restaurant: cart.restaurant, items: cart.items } : { restaurant: null, items: [] };
}

export const cartSubtotal = (c: LoadedCart) => c.items.reduce((sum, i) => sum + i.dish.price * i.quantity, 0);
export const cartTotal = (c: LoadedCart) => cartSubtotal(c) + DELIVERY_FEE;
/** Dishes cook side by side, so an order takes as long as its slowest dish, plus travel. */
export const cartEta = (c: LoadedCart, user: User) =>
  c.restaurant ? Math.max(...c.items.map((i) => i.dish.prepMinutes)) + travelMinutes(c.restaurant, user) : 0;

/** Fingerprint of exactly what a preview showed. Any change to dishes, quantities, prices or address changes it. */
export const cartHash = (c: LoadedCart, user: User) =>
  createHash("sha256")
    .update(JSON.stringify([c.restaurant?.id, user.address, user.lat, user.lng, c.items.map((i) => [i.dish.id, i.quantity, i.dish.price]).sort()]))
    .digest("hex");

export function cartView(c: LoadedCart, user: User) {
  const total = cartTotal(c);
  const warnings: string[] = [];
  if (c.restaurant && !c.restaurant.isOpen) warnings.push(`${c.restaurant.name} is closed right now, so this cart cannot be ordered.`);
  if (user.budget !== null && total > user.budget) warnings.push(`₹${total} is above the user's budget of ₹${user.budget}.`);
  const unverified = untrackedAllergens(user.allergens);
  if (unverified.length && c.items.length) warnings.push(`Twiggy has no data on ${unverified.join(", ")}, so these dishes cannot be verified for it.`);
  return {
    restaurant: c.restaurant && { restaurant_id: c.restaurant.id, name: c.restaurant.name, is_open: c.restaurant.isOpen },
    items: c.items.map(({ dish: d, quantity }) => ({
      dish_id: d.id, name: d.name, quantity, unit_price: d.price, line_total: d.price * quantity, veg_type: d.vegType, spice_level: d.spiceLevel, allergens: d.allergens,
    })),
    subtotal: cartSubtotal(c), delivery_fee: DELIVERY_FEE, total, currency: "INR" as const,
    eta_minutes: c.items.length ? cartEta(c, user) : null, budget: user.budget, warnings,
  };
}
export type CartView = ReturnType<typeof cartView>;

/** Everything that touches one user's cart waits its turn here, so concurrent calls cannot interleave. */
export async function lockCart(tx: Tx, userId: string) {
  await tx.$queryRaw`SELECT 1 FROM carts WHERE "userId" = ${userId} FOR UPDATE`;
}

export function assertDeliverable(r: Restaurant, user: User) {
  if (!r.isOpen) throw new DomainError("RESTAURANT_CLOSED", `${r.name} is closed and cannot take orders. Suggest an open restaurant.`, 409);
  if (r.city !== user.city) throw new DomainError("OUT_OF_DELIVERY_AREA", `${r.name} is in ${r.city} and cannot deliver to ${user.city}.`, 409);
}

export interface AddInput extends RequestLimits { dish_id: string; quantity?: number; replace_cart?: boolean; max_total?: number }

export const viewCart = async (db: Db, user: User) => cartView(await loadCart(db, user.id), user);

export const addToCart = (db: Db, user: User, input: AddInput) =>
  db.$transaction(async (tx) => {
    const id = input.dish_id.trim().toUpperCase();
    const quantity = input.quantity ?? 1;
    const dish = await tx.dish.findUnique({ where: { id }, include: { restaurant: true } });
    if (!dish) throw new DomainError("DISH_NOT_FOUND", `No dish with id "${input.dish_id}". Use a dish_id from search_restaurants or get_menu.`, 404);
    assertAllowed(dish, combineLimits(user, input));
    assertDeliverable(dish.restaurant, user);

    await lockCart(tx, user.id);
    const current = await loadCart(tx, user.id);
    if (current.restaurant && current.restaurant.id !== dish.restaurantId && !input.replace_cart)
      throw new DomainError("DIFFERENT_RESTAURANT", `The cart has dishes from ${current.restaurant.name}, and one order comes from one restaurant. ` +
        "Ask the user, then retry with replace_cart=true to empty the cart first.", 409);
    const kept = input.replace_cart ? { restaurant: null, items: [] } : current;
    const inCart = kept.items.find((i) => i.dish.id === id)?.quantity ?? 0;
    if (inCart + quantity > MAX_QUANTITY) throw new DomainError("TOO_MANY", `A cart can hold at most ${MAX_QUANTITY} of one dish.`, 422);
    const total = cartTotal(kept) + dish.price * quantity;
    if (input.max_total !== undefined && total > input.max_total)
      throw new DomainError("OVER_MAX_TOTAL", `Adding ${quantity} x ${dish.name} makes the total ₹${total}, above the ₹${input.max_total} limit for this request. Pick something cheaper or ask the user.`, 422);

    if (input.replace_cart) await tx.cartItem.deleteMany({ where: { userId: user.id } });
    await tx.cart.update({ where: { userId: user.id }, data: { restaurantId: dish.restaurantId } });
    await tx.cartItem.upsert({
      where: { userId_dishId: { userId: user.id, dishId: id } }, create: { userId: user.id, dishId: id, quantity }, update: { quantity: { increment: quantity } },
    });
    return cartView(await loadCart(tx, user.id), user);
  });

/** Sets the exact quantity of a dish already in the cart. 0 removes it. */
export const updateCartItem = (db: Db, user: User, dishId: string, quantity: number) =>
  db.$transaction(async (tx) => {
    const id = dishId.trim().toUpperCase();
    await lockCart(tx, user.id);
    const where = { userId: user.id, dishId: id };
    const { count } = quantity === 0 ? await tx.cartItem.deleteMany({ where }) : await tx.cartItem.updateMany({ where, data: { quantity } });
    if (!count) throw new DomainError("NOT_IN_CART", `Dish ${id} is not in the cart. view_cart shows what is. Use add_to_cart to add it.`, 404);
    return cartView(await loadCart(tx, user.id), user);
  });

export const clearCart = (db: Db, user: User) =>
  db.$transaction(async (tx) => {
    await lockCart(tx, user.id);
    await tx.cartItem.deleteMany({ where: { userId: user.id } });
    return cartView({ restaurant: null, items: [] }, user);
  });
