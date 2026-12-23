import { randomBytes, randomInt } from "node:crypto";
import { assertDeliverable, cartEta, cartHash, cartTotal, cartView, loadCart, lockCart, type LoadedCart, type Tx } from "./cart.ts";
import type { Db } from "./db.ts";
import { DomainError } from "./errors.ts";
import type { OrderStatus } from "./generated/client.ts";
import { assertAllowed, combineLimits, stepUpReasons, type RequestLimits } from "./safety/guardrails.ts";
import type { User } from "./users.ts";

export const LIFECYCLE = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const satisfies OrderStatus[];
const CANCELLABLE: OrderStatus[] = ["PLACED", "ACCEPTED"];

export interface OrderOptions {
  confirmationTtlSeconds: number;
  /** Seconds spent in PLACED, ACCEPTED, PREPARING and OUT_FOR_DELIVERY. */
  stageSeconds: number[];
}

/** Runs at preview and again when ordering, against live data both times. */
function assertOrderable(cart: LoadedCart, user: User, extra: RequestLimits) {
  if (!cart.restaurant) throw new DomainError("CART_EMPTY", "The cart is empty. Add a dish first.", 409);
  assertDeliverable(cart.restaurant, user);
  const limits = combineLimits(user, extra);
  for (const { dish } of cart.items) assertAllowed(dish, limits);
}

async function createConfirmation(tx: Tx, user: User, cart: LoadedCart, extra: RequestLimits, reasons: string[], stage: 1 | 2, ttl: number) {
  // Only the newest preview can be ordered.
  await tx.confirmation.updateMany({ where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { expiresAt: new Date() } });
  const row = await tx.confirmation.create({
    data: {
      id: `cnf_${randomBytes(18).toString("base64url")}`, userId: user.id, cartHash: cartHash(cart, user),
      restrictions: { ...(extra.diet && { diet: extra.diet }), ...(extra.avoid_allergens && { avoid_allergens: extra.avoid_allergens }) },
      total: cartTotal(cart), etaMinutes: cartEta(cart, user), reasons, stage, expiresAt: new Date(Date.now() + ttl * 1000),
    },
  });
  return { confirmation_id: row.id, expires_at: row.expiresAt.toISOString() };
}

export interface PreviewInput extends RequestLimits { max_total?: number }

export const previewOrder = (db: Db, user: User, input: PreviewInput, options: OrderOptions) =>
  db.$transaction(async (tx) => {
    await lockCart(tx, user.id);
    const cart = await loadCart(tx, user.id);
    const extra = { diet: input.diet, avoid_allergens: input.avoid_allergens };
    assertOrderable(cart, user, extra);
    const view = cartView(cart, user);
    if (input.max_total !== undefined && view.total > input.max_total) view.warnings.push(`₹${view.total} is above the ₹${input.max_total} limit for this request.`);
    const reasons = stepUpReasons(view.total, user.budget);
    return {
      ...(await createConfirmation(tx, user, cart, extra, reasons, 1, options.confirmationTtlSeconds)),
      cart: view,
      delivery_address: user.address,
      requires_second_confirmation: reasons.length > 0,
      second_confirmation_reasons: reasons,
      next_step: "Show this preview to the user and wait for an explicit yes. Only then call place_order with this confirmation_id." +
        (reasons.length ? " place_order will then return a second confirmation_id, and the user must be asked again." : ""),
    };
  });
export type OrderPreview = Awaited<ReturnType<typeof previewOrder>>;

export type PlaceResult =
  | { placed: true; order: OrderView }
  | { placed: false; confirmation_id: string; expires_at: string; total: number; reasons: string[] };

/**
 * The only code path that creates an order. The cart lock makes concurrent calls with one
 * confirmation run one after the other, and the second then finds it used.
 */
export async function placeOrder(db: Db, user: User, confirmationId: string, options: OrderOptions): Promise<PlaceResult> {
  const result = await db.$transaction(async (tx) => {
    await lockCart(tx, user.id);
    const conf = await tx.confirmation.findFirst({ where: { id: confirmationId.trim(), userId: user.id }, include: { order: { select: { id: true } } } });
    if (!conf) throw new DomainError("INVALID_CONFIRMATION", "Unknown confirmation_id. Call preview_order, show the preview, and get the user's yes.", 403);
    if (conf.usedAt)
      throw new DomainError("CONFIRMATION_USED", conf.order ? `This confirmation was already used for order ${conf.order.id}. Nothing new was ordered.`
        : "This confirmation was already used. Use the newer confirmation_id.", 409, conf.order ? { order_id: conf.order.id } : {});
    if (conf.expiresAt <= new Date()) throw new DomainError("CONFIRMATION_EXPIRED", "This confirmation has expired. Call preview_order again and ask the user again.", 410);

    const cart = await loadCart(tx, user.id);
    if (cartHash(cart, user) !== conf.cartHash)
      throw new DomainError("CART_CHANGED", "The cart, a price or the address changed after the preview. Call preview_order again and ask the user again.", 409);
    const extra = conf.restrictions as RequestLimits;
    assertOrderable(cart, user, extra);

    await tx.confirmation.update({ where: { id: conf.id }, data: { usedAt: new Date() } });
    if (conf.reasons.length && conf.stage === 1) {
      const second = await createConfirmation(tx, user, cart, extra, conf.reasons, 2, options.confirmationTtlSeconds);
      return { placed: false as const, ...second, total: conf.total, reasons: conf.reasons };
    }

    const now = new Date();
    const id = `TW${Array.from({ length: 8 }, () => "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"[randomInt(32)]).join("")}`;
    await tx.order.create({
      data: {
        id, userId: user.id, confirmationId: conf.id, restaurantId: cart.restaurant!.id, total: conf.total, etaMinutes: conf.etaMinutes, address: user.address,
        placedAt: now, nextTransitionAt: new Date(now.getTime() + options.stageSeconds[0]! * 1000),
        items: { create: cart.items.map(({ dish, quantity }) => ({ dishId: dish.id, name: dish.name, quantity, unitPrice: dish.price })) },
        events: { create: { status: "PLACED", at: now } },
      },
    });
    await tx.cartItem.deleteMany({ where: { userId: user.id } });
    return { placed: true as const, id };
  });
  return result.placed ? { placed: true, order: await getOrder(db, user.id, result.id) } : result;
}

export async function getOrder(db: Db, userId: string, orderId?: string) {
  const o = await db.order.findFirst({
    where: { userId, ...(orderId !== undefined && { id: orderId.trim().toUpperCase() }) }, orderBy: { placedAt: "desc" },
    include: { restaurant: { select: { id: true, name: true } }, items: { orderBy: { dishId: "asc" } }, events: { orderBy: { id: "asc" } } },
  });
  if (!o) throw new DomainError("ORDER_NOT_FOUND", orderId ? `No order "${orderId}" for this user.` : "This user has no orders yet.", 404);
  return {
    order_id: o.id, status: o.status, restaurant: { restaurant_id: o.restaurant.id, name: o.restaurant.name },
    items: o.items.map((i) => ({ dish_id: i.dishId, name: i.name, quantity: i.quantity, unit_price: i.unitPrice })),
    total: o.total, delivery_address: o.address, eta_minutes: o.etaMinutes, placed_at: o.placedAt.toISOString(), can_cancel: CANCELLABLE.includes(o.status),
    history: o.events.map((e) => ({ status: e.status, at: e.at.toISOString() })),
  };
}
export type OrderView = Awaited<ReturnType<typeof getOrder>>;

export async function listOrders(db: Db, userId: string, limit = 20) {
  const rows = await db.order.findMany({ where: { userId }, orderBy: { placedAt: "desc" }, take: limit, select: { id: true } });
  return Promise.all(rows.map((r) => getOrder(db, userId, r.id)));
}

export async function cancelOrder(db: Db, user: User, orderId: string): Promise<OrderView> {
  const id = orderId.trim().toUpperCase();
  await db.$transaction(async (tx) => {
    // One conditional update, so a cancel and a status change cannot both win.
    const { count } = await tx.order.updateMany({ where: { id, userId: user.id, status: { in: CANCELLABLE } }, data: { status: "CANCELLED", nextTransitionAt: null } });
    if (count) return void (await tx.orderEvent.create({ data: { orderId: id, status: "CANCELLED" } }));
    const o = await tx.order.findFirst({ where: { id, userId: user.id } });
    if (!o) throw new DomainError("ORDER_NOT_FOUND", `No order "${orderId}" for this user.`, 404);
    throw new DomainError("CANNOT_CANCEL", `Order ${id} is ${o.status}. Orders can be cancelled only until the kitchen starts preparing.`, 409);
  });
  return getOrder(db, user.id, id);
}
