import { avoided, clarifyingQuestion, languageOf, NO_LIMITS, readConsent, readWishes, strictest, updateLimits, wantsToBrowse, quantityIn } from "@twiggy/agent";
import { describe, expect, it } from "vitest";
import { loadDataset } from "../../scripts/dataset.ts";

describe("consent", () => {
  it.each(["yes", "Yes!", "yes please", "yeah, go ahead", "ok", "Okay place the order", "confirm", "sure, do it", "please place this order", "haan", "haan ji, order kar do", "theek hai", "हाँ", "👍", "yes i want to order it"])(
    "%s is a yes", (m) => expect(readConsent(m)).toBe("plain_yes"));
  it.each(["yes but make it two", "yes?", "ok what about dessert", "yes and add a lassi", "is it spicy", "looks nice", "place", "please", "order", "what is in my cart", "", "yes yes cancel my other order", "make it two", "ok no onions", "place another order for a dosa", "the second one", "did you order it?"])(
    "%s is not a yes", (m) => expect(readConsent(m)).not.toBe("plain_yes"));
  it.each(["no", "No thanks", "nahi", "wait", "cancel it", "don't order it", "not now"])("%s is a no", (m) => expect(readConsent(m)).toBe("no"));
  it("reads a no with a new request as a new request", () => expect(readConsent("no, make it two plates of the dosa instead")).toBe("other"));
});

describe("limits stated in chat", () => {
  const read = (...messages: string[]) => messages.reduce(updateLimits, NO_LIMITS);
  it.each<[string, string[]]>([
    ["I am allergic to soy", ["soy"]], ["chinese food, I'm allergic to peanuts and shellfish", ["peanut", "shellfish"]], ["I have a nut allergy", ["peanut", "tree_nut"]],
    ["lactose intolerant here, get me lunch", ["dairy"]], ["mujhe moongphali se allergy hai", ["peanut"]], ["I am allergic to kiwi", ["kiwi"]], ["allergic to eggs, milk or prawns", ["egg", "dairy", "shellfish"]],
    ["I'm not allergic to peanuts", []], ["something nice", []],
  ])("%s", (m, want) => expect(read(m).allergies.sort()).toEqual(want.sort()));
  it.each<[string, string[]]>([
    ["no peanuts", ["peanut"]], ["without dairy or egg", ["dairy", "egg"]], ["gluten free please", ["gluten"]], ["a dosa with no onions", ["onion"]], ["vegan food", ["dairy", "egg"]],
    ["no problem", []], ["no thanks, that is fine", []], ["without delay", []],
  ])("%s", (m, want) => expect(avoided(read(m)).sort()).toEqual(want.sort()));
  it("keeps allergies for the whole conversation", () => expect(read("I'm allergic to peanuts", "get me a dosa", "actually make it a biryani").allergies).toEqual(["peanut"]));
  it.each<[string, number | undefined, number | undefined]>([
    ["spicy under 300 in 30 minutes", 300, undefined], ["under ₹1,200", 1200, undefined], ["300 ke andar kuch teekha", 300, undefined], ["my budget is 250", 250, undefined],
    ["below rs. 150 each", undefined, 150], ["under 200 per person", undefined, 200], ["within 30 minutes", undefined, undefined], ["order 10 paneer biryanis", undefined, undefined], ["dosa for 2 under 30 min", undefined, undefined],
  ])("%s: total %s, each %s", (m, total, each) => expect(read(m)).toMatchObject({ ...(total && { maxTotal: total }), ...(each && { maxPrice: each }) }) ?? expect([read(m).maxTotal, read(m).maxPrice]).toEqual([total, each]));
  it("replaces or lifts a price limit when the user says so", () => {
    expect(read("under 300", "actually under 500").maxTotal).toBe(500);
    expect(read("under 300", "forget the budget").maxTotal).toBeUndefined();
  });
  it("keeps an identity diet, and drops a one-off diet when meat is asked for", () => {
    expect(read("I am vegetarian", "chicken biryani").identity).toBe("veg");
    expect(read("a veg curry", "now a chicken biryani").diet).toBeUndefined();
    expect(strictest("nonveg", "jain", "veg")).toBe("jain");
  });
  it("reads wishes for one message", () => {
    expect(readWishes("something spicy in 30 minutes")).toEqual({ min_spice: 3, max_eta_minutes: 30 });
    expect(readWishes("swap the paneer for something less spicy")).toEqual({ max_spice: 2 });
  });
});

describe("ask or act", () => {
  const fresh = { cartEmpty: true, offered: false, asked: false };
  it("asks on exactly the sample intents that expect a question", () => {
    for (const i of loadDataset().intents) {
      const asks = (i.expect as { asks_clarifying_question?: boolean }).asks_clarifying_question === true;
      expect(clarifyingQuestion(i.text, fresh) !== null, `${i.id}: ${i.text}`).toBe(asks);
    }
  });
  it.each(["I'm hungry", "order some food", "kuch accha khana hai", "get me lunch", "add one more", "swap it", "surprise me", "change that"])("asks: %s", (m) => expect(clarifyingQuestion(m, fresh)).toMatch(/\?$/));
  it.each(["paneer", "something spicy", "a dosa", "hi", "where is my order", "same as last time", "cancel my order", "what can you do", "food under 200", "a light jain lunch"])("acts: %s", (m) => expect(clarifyingQuestion(m, fresh)).toBeNull());
  it("acts on a reference once there is something to refer to, and never asks twice", () => {
    expect(clarifyingQuestion("make it two", { ...fresh, cartEmpty: false })).toBeNull();
    expect(clarifyingQuestion("the second one", { ...fresh, offered: true })).toBeNull();
    expect(clarifyingQuestion("something nice", { ...fresh, asked: true })).toBeNull();
  });
  it("tells browsing from ordering", () => {
    expect(wantsToBrowse("Find spicy vegetarian food under ₹300")).toBe(true);
    expect(wantsToBrowse("order from Spice House 7, whatever they recommend")).toBe(false);
    expect(wantsToBrowse("chicken biryani for two")).toBe(false);
  });
});

it.each([["two dosas", 2], ["chicken biryani for two", 2], ["order 10 paneer rolls", 10], ["a dosa", undefined], ["dosa under 50", undefined], ["dosa in 30 minutes", undefined], ["dosa for ₹90", undefined], ["the first one please", undefined]])(
  "reads the quantity in %s", (text, n) => expect(quantityIn(text)).toBe(n));

describe("the language of a message", () => {
  it("is English for every sample intent", () => {
    for (const i of loadDataset().intents) expect(languageOf(i.text), i.text).toBe("english");
  });
  it.each([["bhaiya ek masala dosa bhej do", "hinglish"], ["paneer chahiye", "hinglish"], ["two aloo parathas and dahi", "english"], ["Dosa ₹300 👍", "english"], ["தோசை வேண்டும்", "other"]])("%s", (text, language) => expect(languageOf(text)).toBe(language));
});
