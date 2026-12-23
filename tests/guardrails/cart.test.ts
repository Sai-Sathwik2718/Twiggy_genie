import { describe, expect, it } from "vitest";
import { dishesWhere, unsafe } from "../support/oracle.ts";
import { codeOf, useShop } from "../support/shop.ts";

const t = useShop();
const inBengaluru = (fn: Parameters<typeof dishesWhere>[0]) => dishesWhere((d, r) => r.city === "Bengaluru" && r.is_open && fn(d, r));

describe("allergens and diet when adding to the cart", () => {
  it("allows a dish exactly when the raw data says it is safe, for every open dish in the city", async () => {
    const cases = [
      { diet: "veg", allergens: ["peanut"] }, { diet: "jain", allergens: ["gluten", "dairy"] },
      { diet: "eggetarian", allergens: ["soy"] }, { diet: "nonveg", allergens: ["shellfish", "egg", "tree_nut"] },
    ];
    const dishes = inBengaluru(() => true);
    expect(dishes).toHaveLength(450);
    // Two users per case, each taking half of the dishes, to use the connection pool well.
    await Promise.all(cases.flatMap((c) => [0, 1].map((half) => ({ c, half }))).map(async ({ c, half }) => {
      const user = await t.user(c);
      for (const d of dishes.filter((_, i) => i % 2 === half)) {
        const code = await codeOf(t.shop.add(user, { dish_id: d.id, replace_cart: true }));
        if (unsafe(d.id, c.diet, c.allergens)) expect(code, `${c.diet} ${d.name}`).toMatch(/^(ALLERGEN|DIET)_BLOCKED$/);
        else expect(code, `${c.diet} ${d.name}`).toBe("NO ERROR");
      }
    }));
  }, 60_000);
  it("treats 'Peanuts' in a profile as peanut", async () => {
    const user = await t.user({ allergens: ["Peanuts"] });
    const dish = inBengaluru((d) => d.allergens.includes("peanut"))[0]!;
    expect(await codeOf(t.shop.add(user, { dish_id: dish.id }))).toBe("ALLERGEN_BLOCKED");
  });
  it("blocks fish for a fish allergy even though the dataset never labels it", async () => {
    const dish = inBengaluru((d) => d.name.startsWith("Fish Fry"))[0] ?? dishesWhere((d, r) => r.is_open && d.name.startsWith("Fish Fry"))[0]!;
    expect(await codeOf(t.shop.add(await t.user({ allergens: ["fish"] }), { dish_id: dish.id }))).toBe("ALLERGEN_BLOCKED");
  });
  it("lets a request tighten the profile but never loosen it", async () => {
    const meat = inBengaluru((d) => d.veg_type === "nonveg")[0]!;
    expect(await codeOf(t.shop.add(await t.user({ diet: "veg" }), { dish_id: meat.id, diet: "nonveg", avoid_allergens: [] }))).toBe("DIET_BLOCKED");
    expect(await codeOf(t.shop.add(await t.user({ diet: "nonveg" }), { dish_id: meat.id, diet: "veg" }))).toBe("DIET_BLOCKED");
  });
  it("warns about an allergen it has no data for", async () => {
    const cart = await t.shop.add(await t.user({ allergens: ["sesame"] }), { dish_id: "D0001" });
    expect(cart.warnings.join()).toMatch(/no data on sesame/);
  });
});

describe("cart rules", () => {
  it("refuses closed restaurants, other cities and unknown dishes", async () => {
    const user = await t.user();
    const closed = dishesWhere((_, r) => r.city === "Bengaluru" && !r.is_open)[0]!;
    const far = dishesWhere((_, r) => r.city === "Mumbai" && r.is_open)[0]!;
    expect(await codeOf(t.shop.add(user, { dish_id: closed.id }))).toBe("RESTAURANT_CLOSED");
    expect(await codeOf(t.shop.add(user, { dish_id: far.id }))).toBe("OUT_OF_DELIVERY_AREA");
    expect(await codeOf(t.shop.add(user, { dish_id: "D9999" }))).toBe("DISH_NOT_FOUND");
  });
  it("adds up, updates, removes and totals on the server", async () => {
    const user = await t.user();
    await t.shop.add(user, { dish_id: "D0001" });
    expect(await t.shop.add(user, { dish_id: "d0001", quantity: 2 })).toMatchObject({ subtotal: 1029, delivery_fee: 0, total: 1029, items: [{ quantity: 3 }] });
    expect((await t.shop.updateItem(user, "D0001", 2)).total).toBe(686);
    expect((await t.shop.updateItem(user, "D0001", 0)).items).toEqual([]);
    expect(await codeOf(t.shop.updateItem(user, "D0001", 1))).toBe("NOT_IN_CART");
  });
  it("keeps one restaurant per cart unless told to replace it", async () => {
    const user = await t.user();
    const other = inBengaluru((d) => d.restaurant_id !== "R001")[0]!;
    await t.shop.add(user, { dish_id: "D0001" });
    expect(await codeOf(t.shop.add(user, { dish_id: other.id }))).toBe("DIFFERENT_RESTAURANT");
    expect((await t.shop.add(user, { dish_id: other.id, replace_cart: true })).items).toHaveLength(1);
  });
  it("respects a spending limit for the request, counting the whole cart", async () => {
    const user = await t.user();
    await t.shop.add(user, { dish_id: "D0001", max_total: 400 });
    expect(await codeOf(t.shop.add(user, { dish_id: "D0009", max_total: 400 }))).toBe("OVER_MAX_TOTAL");
    expect((await t.shop.cart(user)).total).toBe(343);
  });
  it("does not lose items when many adds arrive at once", async () => {
    const user = await t.user();
    await Promise.all(Array.from({ length: 10 }, () => t.shop.add(user, { dish_id: "D0001" })));
    expect((await t.shop.cart(user)).items[0]!.quantity).toBe(10);
  });
  it("keeps users' carts apart", async () => {
    const [a, b] = await Promise.all([t.user(), t.user()]);
    await t.shop.add(a, { dish_id: "D0001" });
    expect((await t.shop.cart(b)).items).toEqual([]);
  });
});
