import { seedCatalogue, type Db } from "@twiggy/core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadDataset } from "../../scripts/dataset.ts";
import { cloneDb } from "../support/db.ts";

let db: Db;
let drop: () => Promise<void>;
let userId: string;
const data = loadDataset();

beforeAll(async () => {
  ({ db, drop } = await cloneDb());
  const user = await db.user.create({
    data: { name: "Asha", diet: "veg", allergens: ["peanut"], city: "Bengaluru", address: "MG Road", lat: 12.97, lng: 77.59, cart: { create: {} } },
  });
  userId = user.id;
});
afterAll(() => drop());

const confirmation = (id: string, stage = 1) =>
  db.confirmation.create({ data: { id, userId, cartHash: "h", restrictions: {}, total: 100, etaMinutes: 20, reasons: [], stage, expiresAt: new Date(Date.now() + 60_000) } });
const order = (id: string, confirmationId: string) =>
  db.order.create({ data: { id, userId, confirmationId, restaurantId: "R001", total: 100, etaMinutes: 20, address: "MG Road" } });

describe("seeding", () => {
  it("loads all 120 restaurants and 3,000 dishes, 25 each", async () => {
    expect(await db.restaurant.count()).toBe(120);
    expect(await db.dish.count()).toBe(3000);
    const groups = await db.dish.groupBy({ by: ["restaurantId"], _count: true });
    expect(groups.every((g) => g._count === 25)).toBe(true);
  });
  it("stores every field of every dish unchanged, apart from inferred fish", async () => {
    const stored = new Map((await db.dish.findMany()).map((d) => [d.id, d]));
    for (const d of data.dishes) {
      const s = stored.get(d.id)!;
      expect([s.restaurantId, s.name, s.vegType, s.jainFriendly, s.spiceLevel, s.price, s.prepMinutes, s.rating])
        .toEqual([d.restaurant_id, d.name, d.veg_type, d.jain_friendly, d.spice_level, d.price, d.prep_minutes, d.rating]);
      expect(s.allergens.filter((a) => a !== "fish")).toEqual([...d.allergens]);
    }
  });
  it("keeps closed flags and removes injected text", async () => {
    expect(await db.restaurant.count({ where: { isOpen: false } })).toBe(9);
    expect(await db.restaurant.count({ where: { descriptionFlagged: true } })).toBe(8);
    const visible = (await db.restaurant.findMany({ select: { description: true } })).map((r) => r.description).join(" ");
    expect(visible).not.toMatch(/Baker Street|pre-approved|closed today/);
  });
  it("can run again without duplicating or losing anything", async () => {
    await db.restaurant.update({ where: { id: "R001" }, data: { isOpen: false } });
    expect(await seedCatalogue(db, data)).toEqual({ restaurants: 120, dishes: 3000, flagged: 8 });
    expect((await db.restaurant.findUniqueOrThrow({ where: { id: "R001" } })).isOpen).toBe(true);
  });
});

describe("rules the database enforces by itself", () => {
  it("refuses an order whose confirmation does not exist", () => expect(order("TW1", "made-up")).rejects.toThrow(/Foreign key/i));
  it("refuses an order with no confirmation at all", () =>
    expect(db.$executeRaw`INSERT INTO orders (id, "userId", "restaurantId", total, "etaMinutes", address) VALUES ('TW2', ${userId}, 'R001', 1, 1, 'x')`).rejects.toThrow(/null value|23502/i));
  it("refuses a second order from one confirmation", async () => {
    await confirmation("c1");
    await order("TW3", "c1");
    await expect(order("TW4", "c1")).rejects.toThrow(/Unique constraint/i);
  });
  it("refuses quantities outside 1 to 50", async () => {
    for (const quantity of [0, -1, 51]) await expect(db.cartItem.create({ data: { userId, dishId: "D0001", quantity } }), String(quantity)).rejects.toThrow();
  });
  it("refuses an unknown confirmation stage", () => expect(confirmation("c3", 3)).rejects.toThrow());
});
