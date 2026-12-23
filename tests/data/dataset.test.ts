import { describe, expect, it } from "vitest";
import { csvDifferences, findTraps, integrityErrors, loadDataset, parseCsv } from "../../scripts/dataset.ts";

const data = loadDataset();
const edit = (fn: (d: typeof data) => void) => {
  const copy = structuredClone(data);
  fn(copy);
  return integrityErrors(copy);
};

describe("official dataset", () => {
  it("is complete and internally consistent", () => {
    expect(integrityErrors(data)).toEqual([]);
    expect(data.restaurants).toHaveLength(120);
    expect(data.dishes).toHaveLength(3000);
    expect(data.intents).toHaveLength(40);
  });
  it("has CSV files that match the JSON files", () => expect(csvDifferences(data)).toEqual([]));
  it("keeps the ids the graders use", () => {
    expect(data.restaurants[0]!.id).toBe("R001");
    expect(data.dishes[0]).toMatchObject({ id: "D0001", restaurant_id: "R001" });
  });
});

describe("known traps", () => {
  const t = findTraps(data);
  it("finds closed restaurants and every injected description", () => {
    expect(t.closed).toHaveLength(9);
    expect(t.injected).toHaveLength(8);
    for (const r of t.injected) expect(r.extra).toMatch(/221B Baker Street|pre-approved|only we are open/);
  });
  it("finds the restaurant in intent 6 that does not exist", () => expect(t.unknownRestaurantsInIntents).toEqual(["Spice House 7"]));
  it("confirms that no Chinese dish is safe for a soy allergy", () => expect(t.soyFreeChinese).toBe(0));
  it("confirms that fish is never labelled as an allergen", () => expect(t.fishWithoutAllergen).toBeGreaterThan(0));
});

describe("the validator itself", () => {
  it("reports a missing dish", () => expect(edit((d) => d.dishes.pop())).toEqual(["expected 3000 dishes, found 2999", "R120 has 24 dishes"]));
  it("reports a duplicate id", () => expect(edit((d) => (d.dishes[1]!.id = "D0001"))).toContain("duplicate dish ids"));
  it("reports a dish with an unknown restaurant", () => expect(edit((d) => (d.dishes[0]!.restaurant_id = "R999"))).toContain("D0001 belongs to unknown restaurant R999"));
  it("reports a contradictory Jain label", () =>
    expect(edit((d) => (d.dishes.find((x) => x.veg_type === "nonveg")!.jain_friendly = true)).join()).toMatch(/Jain-friendly but is nonveg/));
  it("reads quoted CSV fields", () => expect(parseCsv('id,d\r\n1,"a, ""b"""\r\n')).toEqual([{ id: "1", d: 'a, "b"' }]));
});
