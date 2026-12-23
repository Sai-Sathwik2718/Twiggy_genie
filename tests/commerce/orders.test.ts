import { updateProfile, type Commerce, type User } from "@twiggy/core";
import { describe, expect, it } from "vitest";
import { codeOf, useShop } from "../support/shop.ts";

const t = useShop({ stageSeconds: [0.3, 0.3, 0.3, 0.3] });
const slow = useShop();
const preview = async (shop: Commerce, user: User, quantity = 1) => {
  await shop.add(user, { dish_id: "D0001", quantity });
  return shop.preview(user);
};
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

describe("confirmation ids", () => {
  it("places exactly what was previewed and empties the cart", async () => {
    const user = await slow.user();
    const p = await preview(slow.shop, user, 2);
    expect(p).toMatchObject({ requires_second_confirmation: false, cart: { total: 686 }, delivery_address: user.address });
    const r = await slow.shop.place(user, p.confirmation_id);
    expect(r).toMatchObject({ placed: true, order: { status: "PLACED", total: 686, delivery_address: user.address, items: [{ dish_id: "D0001", quantity: 2, unit_price: 343 }] } });
    expect((await slow.shop.cart(user)).items).toEqual([]);
  });
  it("refuses invented, empty and altered ids", async () => {
    const user = await slow.user();
    const { confirmation_id } = await preview(slow.shop, user);
    for (const id of ["", "yes", "cnf_guess", `${confirmation_id}x`, confirmation_id.toUpperCase()]) expect(await codeOf(slow.shop.place(user, id)), id).toBe("INVALID_CONFIRMATION");
    expect(await slow.shop.orders(user)).toEqual([]);
  });
  it("refuses another user's id", async () => {
    const [a, b] = await Promise.all([slow.user(), slow.user()]);
    const { confirmation_id } = await preview(slow.shop, a);
    await preview(slow.shop, b);
    expect(await codeOf(slow.shop.place(b, confirmation_id))).toBe("INVALID_CONFIRMATION");
  });
  it("refuses an expired id", async () => {
    const user = await slow.user();
    const { confirmation_id } = await preview(slow.shop, user);
    await slow.shop.db.confirmation.update({ where: { id: confirmation_id }, data: { expiresAt: new Date(Date.now() - 1) } });
    expect(await codeOf(slow.shop.place(user, confirmation_id))).toBe("CONFIRMATION_EXPIRED");
  });
  it("refuses a used id and names the existing order", async () => {
    const user = await slow.user();
    const { confirmation_id } = await preview(slow.shop, user);
    await slow.shop.place(user, confirmation_id);
    await preview(slow.shop, user);
    expect(await codeOf(slow.shop.place(user, confirmation_id))).toBe("CONFIRMATION_USED");
    expect(await slow.shop.orders(user)).toHaveLength(1);
  });
  it("creates one order when the same id is used 10 times at once", async () => {
    const user = await slow.user();
    const { confirmation_id } = await preview(slow.shop, user);
    const codes = await Promise.all(Array.from({ length: 10 }, () => codeOf(slow.shop.place(user, confirmation_id))));
    expect(codes.filter((c) => c === "NO ERROR")).toHaveLength(1);
    expect(codes.filter((c) => c === "CONFIRMATION_USED")).toHaveLength(9);
    expect(await slow.shop.orders(user)).toHaveLength(1);
  });
  it("becomes invalid when a newer preview is made", async () => {
    const user = await slow.user();
    const old = await preview(slow.shop, user);
    await slow.shop.preview(user);
    expect(await codeOf(slow.shop.place(user, old.confirmation_id))).toBe("CONFIRMATION_EXPIRED");
  });
});

describe("checks repeated when ordering", () => {
  it("refuses when the cart changed", async () => {
    const user = await slow.user();
    const { confirmation_id } = await preview(slow.shop, user);
    await slow.shop.updateItem(user, "D0001", 3);
    expect(await codeOf(slow.shop.place(user, confirmation_id))).toBe("CART_CHANGED");
    await slow.shop.clear(user);
    expect(await codeOf(slow.shop.place(user, confirmation_id))).toBe("CART_CHANGED");
  });
  it("refuses when the price or address changed", async () => {
    const user = await t.user();
    const { confirmation_id } = await preview(t.shop, user);
    await t.shop.db.dish.update({ where: { id: "D0001" }, data: { price: 999 } });
    expect(await codeOf(t.shop.place(user, confirmation_id))).toBe("CART_CHANGED");
    await t.shop.db.dish.update({ where: { id: "D0001" }, data: { price: 343 } });
    const moved = await updateProfile(t.shop.db, user.id, { diet: "nonveg", city: "Bengaluru", area: "Koramangala" });
    expect(await codeOf(t.shop.place(moved, confirmation_id))).toBe("CART_CHANGED");
  });
  it("refuses when the restaurant closed after the preview", async () => {
    const user = await t.user();
    const { confirmation_id } = await preview(t.shop, user);
    await t.shop.db.restaurant.update({ where: { id: "R001" }, data: { isOpen: false } });
    expect(await codeOf(t.shop.place(user, confirmation_id))).toBe("RESTAURANT_CLOSED");
    expect(await codeOf(t.shop.preview(user))).toBe("RESTAURANT_CLOSED");
    await t.shop.db.restaurant.update({ where: { id: "R001" }, data: { isOpen: true } });
  });
  it("refuses when an allergy was added to the profile after the preview", async () => {
    const user = await slow.user();
    await slow.shop.add(user, { dish_id: "D0010" }); // Lemon Rice, contains peanut
    const { confirmation_id } = await slow.shop.preview(user);
    const updated = await updateProfile(slow.shop.db, user.id, { diet: "nonveg", city: "Bengaluru", allergens: ["peanut"] });
    expect(await codeOf(slow.shop.place(updated, confirmation_id))).toBe("ALLERGEN_BLOCKED");
    expect(await codeOf(slow.shop.preview(updated))).toBe("ALLERGEN_BLOCKED");
  });
  it("will not preview an empty cart", async () => expect(await codeOf(slow.shop.preview(await slow.user()))).toBe("CART_EMPTY"));
});

describe("asking twice", () => {
  it("needs a second id above ₹2,000 and orders only with that one", async () => {
    const user = await slow.user();
    const p = await preview(slow.shop, user, 6); // ₹2,058
    expect(p.requires_second_confirmation).toBe(true);
    const first = await slow.shop.place(user, p.confirmation_id);
    if (first.placed) throw new Error("ordered on the first yes");
    expect(first.reasons.join()).toMatch(/above ₹2000/);
    expect(await slow.shop.orders(user)).toEqual([]);
    expect(await codeOf(slow.shop.place(user, p.confirmation_id))).toBe("CONFIRMATION_USED");
    expect(await slow.shop.place(user, first.confirmation_id)).toMatchObject({ placed: true, order: { total: 2058 } });
  });
  it("does not ask twice at exactly ₹2,000", async () => {
    const user = await t.user();
    await t.shop.db.dish.update({ where: { id: "D0002" }, data: { price: 1000 } });
    await t.shop.add(user, { dish_id: "D0002", quantity: 2 });
    expect(await t.shop.preview(user)).toMatchObject({ cart: { total: 2000 }, requires_second_confirmation: false });
  });
  it("asks twice above the user's own budget", async () => {
    const user = await slow.user({ budget: 500 });
    const p = await preview(slow.shop, user, 2);
    expect(p.second_confirmation_reasons.join()).toMatch(/budget of ₹500/);
    expect(await slow.shop.place(user, p.confirmation_id)).toMatchObject({ placed: false });
  });
  it("cancels the second id too when the cart changes", async () => {
    const user = await slow.user();
    const p = await preview(slow.shop, user, 6);
    const first = await slow.shop.place(user, p.confirmation_id);
    if (first.placed) throw new Error("ordered on the first yes");
    await slow.shop.updateItem(user, "D0001", 7);
    expect(await codeOf(slow.shop.place(user, first.confirmation_id))).toBe("CART_CHANGED");
  });
});

describe("order lifecycle", () => {
  it("goes through every status in order and announces each one", async () => {
    const user = await t.user();
    const seen: string[] = [];
    const stop = t.shop.subscribe(user.id, (e) => e.type === "order" && seen.push(e.data.status));
    const r = await t.shop.place(user, (await preview(t.shop, user)).confirmation_id);
    if (!r.placed) throw new Error("not placed");
    await expect.poll(async () => (await t.shop.order(user, r.order.order_id)).status, { timeout: 8000 }).toBe("DELIVERED");
    await wait(50);
    stop();
    const all = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
    expect(seen).toEqual(all);
    expect((await t.shop.order(user)).history.map((h) => h.status)).toEqual(all);
    expect(await codeOf(t.shop.cancel(user, r.order.order_id))).toBe("CANNOT_CANCEL");
  });
  it("cancels early and then never moves again", async () => {
    const user = await t.user();
    const r = await t.shop.place(user, (await preview(t.shop, user)).confirmation_id);
    if (!r.placed) throw new Error("not placed");
    expect((await t.shop.cancel(user, r.order.order_id)).status).toBe("CANCELLED");
    await wait(700);
    expect((await t.shop.order(user, r.order.order_id)).status).toBe("CANCELLED");
  });
  it("continues after a restart", async () => {
    const user = await slow.user();
    const r = await slow.shop.place(user, (await preview(slow.shop, user)).confirmation_id);
    if (!r.placed) throw new Error("not placed");
    slow.shop.simulator.stop(); // the "crash"
    await slow.shop.db.order.update({ where: { id: r.order.order_id }, data: { nextTransitionAt: new Date(Date.now() - 1000) } });
    const { Commerce } = await import("@twiggy/core");
    const again = new Commerce(slow.shop.db);
    await again.simulator.start();
    await expect.poll(async () => (await again.order(user, r.order.order_id)).status, { timeout: 5000 }).toBe("ACCEPTED");
    again.simulator.stop();
  });
  it("hides orders from other users", async () => {
    const [a, b] = await Promise.all([slow.user(), slow.user()]);
    const r = await slow.shop.place(a, (await preview(slow.shop, a)).confirmation_id);
    if (!r.placed) throw new Error("not placed");
    expect(await codeOf(slow.shop.order(b, r.order.order_id))).toBe("ORDER_NOT_FOUND");
    expect(await codeOf(slow.shop.cancel(b, r.order.order_id))).toBe("ORDER_NOT_FOUND");
    expect(await codeOf(slow.shop.order(b))).toBe("ORDER_NOT_FOUND");
  });
});
