/**
 * Clicks through the built web app in a real browser, against the real API, database and MCP server.
 * Only the language model is scripted. Needs: npm run db:up, npm run build:web, and Chrome or Edge.
 * SHOTS=<folder> also saves screenshots.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { ChatModel, ChatRequest } from "@twiggy/agent";
import { chromium, type Page } from "playwright-core";

process.env.TEST_TEMPLATE = "twiggy_web_template";
const { default: setup } = await import("../support/global-setup.ts");
const { cloneDb } = await import("../support/db.ts");
const { ScriptedModel } = await import("../support/genie.ts");
const { start } = await import("../../apps/api/src/index.ts");

const web = fileURLToPath(new URL("../../apps/web/out/", import.meta.url));
if (!existsSync(`${web}index.html`)) throw new Error("Build the web app first: npm run build:web");
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

const script = new ScriptedModel();
/** The end of a reply waits for this, so that a test can look at a half-finished one. */
let rest = Promise.resolve();
/** Speaks slowly, so that replies arrive in parts. */
const model: ChatModel = {
  async chat(r: ChatRequest) {
    const parts: string[] = [];
    const reply = await script.chat({ ...r, onText: (d) => void parts.push(d) });
    for (const [i, p] of parts.entries()) {
      if (i === parts.length - 2) await rest;
      await new Promise((ok) => setTimeout(ok, 40));
      r.signal?.throwIfAborted();
      r.onText(p);
    }
    return reply;
  },
};

const dropTemplate = await setup();
const clone = await cloneDb();
const config = { port: 8790, webDir: web, databaseUrl: clone.url, jwtSecret: "web-test-secret-web-test-secret-web-test", corsOrigins: [], secureCookies: false, trustProxy: 0, chatTurnsPerHour: 1000, confirmationTtlSeconds: 600, stageSeconds: [8, 3, 3, 3], llm: null };
let api = await start(config, model);
const { url } = api;
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch({ channel: "msedge" }));
const pageErrors: string[] = [];
let page: Page;

const step = async (name: string, work: () => Promise<void>) => {
  const at = Date.now();
  await work();
  console.log(`ok  ${name} (${Date.now() - at} ms)`);
};
const shot = async (name: string) => void (shots && (await page.screenshot({ path: `${shots}/${name}.png` })));
const say = async (text: string) => {
  await page.getByLabel("Message Genie").fill(text);
  await page.keyboard.press("Enter");
};
const idle = () => page.getByRole("button", { name: "Send" }).waitFor();
/** The button is above the message box, so the user sees it without scrolling. */
const inView = async (name: string) => {
  await page.waitForTimeout(500);
  const button = await page.getByRole("button", { name }).last().boundingBox();
  const box = await page.getByLabel("Message Genie").boundingBox();
  assert(button && box && button.y + button.height <= box.y, `"${name}" is hidden behind the message box`);
};
const cart = () => page.getByRole("complementary", { name: "Cart and orders" });
const seen = (r: ChatRequest) => JSON.parse(r.messages.at(-1)!.content!);
const noSideScroll = async () => assert.equal(await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"), 0, "the page scrolls sideways");

let failed = false;
try {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("console", (m) => m.text().includes("Content Security Policy") && pageErrors.push(m.text()));

  await step("a wrong login is explained", async () => {
    await page.goto(url);
    await page.getByLabel("Email").fill("asha@example.com");
    await page.getByLabel("Password").fill("wrong-password");
    await page.getByRole("button", { name: "Log in" }).click();
    await page.getByText("Wrong email or password.").waitFor();
    await shot("01-login");
  });
  await step("sign up with a profile", async () => {
    await page.getByRole("button", { name: "Create an account" }).click();
    await page.getByLabel("Name").fill("Asha Rao");
    await page.getByLabel("Password").fill("correct-horse");
    await page.getByText("Vegetarian", { exact: true }).click();
    await page.getByText("peanut", { exact: true }).click();
    await page.getByLabel("Anything else").fill("sesame");
    await page.getByText("Menus here don't label sesame").waitFor();
    await page.getByRole("combobox", { name: /^City/ }).selectOption("Bengaluru");
    await page.getByLabel("Flat and street").fill("12, 4th Cross");
    await page.getByLabel("Budget").fill("600");
    await shot("02-signup");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("heading", { name: "What are you hungry for, Asha?" }).waitFor();
    await page.getByText("Vegetarian, no peanut, no sesame, up to ₹600").waitFor();
    await shot("03-welcome");
  });

  let picks: { name: string; price: number }[] = [];
  await step("a reply streams in parts, with its tool calls and dish cards", async () => {
    script.script({ calls: [["search_restaurants", { query: "dosa" }]] }, (r) => {
      picks = seen(r).restaurants.slice(0, 3).map((x: any) => ({ ...x.dishes[0], at: x.name }));
      return { text: `Here are dosas that fit you:\n${picks.map((p: any, i) => `${i + 1}. **${p.name}** at ${p.at}, ₹${p.price}`).join("\n")}\nWhich one would you like? <img src=x onerror="document.title='hacked'">` };
    });
    let release = () => {};
    rest = new Promise((ok) => (release = ok));
    await say("show me some dosas");
    await page.getByText("search_restaurants").waitFor();
    await page.getByText(picks[0]!.name).first().waitFor();
    assert(await page.getByRole("button", { name: "Stop" }).isVisible(), "the first line should show while Genie is still writing");
    assert.equal(await page.getByText("Which one would you like?").count(), 0);
    // The page grows before the browser reports the last scroll. That must not look like the user scrolling up.
    await page.evaluate(`(() => { const el = document.querySelector("[role=log]").parentElement; const tall = document.createElement("div"); tall.id = "tall"; tall.style.height = "2000px"; el.append(tall); el.dispatchEvent(new Event("scroll")); })()`);
    release();
    await idle();
    assert.equal(await page.getByRole("button", { name: /^Add .* to cart/ }).count(), picks.length);
    await page.getByText("<img src=x").waitFor(); // shown as text, not run
    assert.notEqual(await page.title(), "hacked");
    await shot("04-dishes");
    await idle();
    await page.waitForTimeout(300);
    const below = await page.evaluate(`(() => { const el = document.querySelector("[role=log]").parentElement; const left = el.scrollHeight - el.scrollTop - el.clientHeight; document.getElementById("tall").remove(); return left; })()`);
    assert(Number(below) < 2, `the chat stopped following the reply, ${below} px from the end`);
  });
  await step("Genie adds the dish, the cart updates and the preview waits for a yes", async () => {
    script.script((r) => ({ calls: [["add_to_cart", { dish_id: JSON.parse(r.messages.findLast((m) => m.role === "tool")!.content!).restaurants[1].dishes[0].dish_id }]] }), { text: "Added it." });
    await say("order the second one");
    await page.getByRole("region", { name: "Order preview" }).getByText("Place this order?").waitFor();
    await cart().getByText(picks[1]!.name).waitFor();
    await page.getByText("Twiggy has no data on sesame", { exact: false }).first().waitFor();
    assert.equal(await clone.db.order.count(), 0);
    await shot("05-preview");
  });
  await step("a reload returns to the same question", async () => {
    await page.reload();
    await page.getByText("Place this order?").waitFor();
  });
  await step("yes places the order, and its status moves by itself", async () => {
    await page.getByRole("button", { name: /^Yes, order for/ }).click();
    await page.getByText("Order placed!").waitFor();
    assert.equal(await clone.db.order.count(), 1);
    await cart().locator("[aria-current=step]", { hasText: "Placed" }).waitFor();
    await shot("06-placed");
    await cart().locator("[aria-current=step]", { hasText: "Preparing" }).waitFor({ timeout: 15_000 });
    assert.equal(await cart().getByRole("button", { name: "Cancel order" }).count(), 0, "too late to cancel");
    await shot("07-tracking");
  });

  await step("browse, search and read a menu", async () => {
    await page.getByRole("button", { name: "Browse restaurants" }).click();
    await page.getByText("dishes that fit you").waitFor();
    await shot("08-browse");
    await page.getByRole("button", { name: "Full menu" }).first().click();
    await page.getByRole("dialog").getByText(/fit your profile/).click();
    await shot("09-menu");
    await page.keyboard.press("Escape");
    await page.getByLabel("Dish or restaurant").fill("biryani");
    await page.keyboard.press("Enter");
    await page.getByText("Nothing here fits").waitFor();
    await shot("10-nothing");
  });
  await step("a dish from another restaurant asks before emptying the cart", async () => {
    await page.getByLabel("Dish or restaurant").fill("");
    await page.keyboard.press("Enter");
    const addTo = (n: number) => page.getByRole("main").getByRole("listitem").filter({ has: page.getByRole("button", { name: "Full menu" }) }).nth(n).getByRole("button", { name: /^Add/ }).first();
    await addTo(0).click();
    await cart().getByRole("button", { name: "Check out" }).waitFor();
    const first = await cart().getByRole("heading").first().textContent();
    await addTo(1).click();
    await page.getByRole("dialog", { name: "Start a new cart?" }).waitFor();
    await shot("11-conflict");
    await page.getByRole("button", { name: "Keep my cart" }).click();
    assert.equal(await cart().getByRole("heading").first().textContent(), first);
    await addTo(1).click();
    await page.getByRole("button", { name: "Empty it and add" }).click();
    await cart().getByRole("heading", { name: first!, exact: true }).waitFor({ state: "detached" });
  });
  await step("over budget, checkout asks twice", async () => {
    for (let i = 0; i < 12 && !(await cart().getByText("is above your budget").count()); i++) {
      const more = cart().getByRole("button", { name: /^One more/ }).first();
      await more.click();
      await cart().getByLabel(new RegExp(`^${i + 2} of `)).waitFor();
    }
    await cart().getByText("is above your budget").waitFor();
    await shot("12-over-budget");
    await cart().getByRole("button", { name: "Check out" }).click();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("dialog", { name: "Still want this order?" }).waitFor();
    assert.equal(await clone.db.order.count(), 1);
    await shot("13-second-question");
    await page.getByRole("button", { name: /^Yes, order for/ }).click();
    await cart().getByRole("button", { name: "Cancel order" }).waitFor();
    assert.equal(await clone.db.order.count(), 2);
  });
  await step("over budget, Genie asks twice, and a no stops it", async () => {
    await page.getByRole("button", { name: "New chat" }).click();
    script.script({ calls: [["search_restaurants", { query: "rasmalai" }]] }, (r) => ({ calls: [["add_to_cart", { dish_id: seen(r).restaurants[0].dishes[0].dish_id, quantity: 9 }]] }), { text: "Added." });
    await say("get me 9 rasmalai");
    await page.getByText("I'll ask you once more after your first yes").waitFor();
    await page.getByRole("button", { name: /^Yes, order for/ }).click();
    await page.getByText("Order it anyway?").waitFor();
    await inView("Yes, order it");
    await shot("13b-genie-second-question");
    await page.getByRole("button", { name: "Not yet" }).click();
    await page.getByText("I haven't ordered anything").waitFor();
    assert.equal(await clone.db.order.count(), 2);
  });
  await step("cancel an order before the kitchen starts", async () => {
    await cart().getByRole("button", { name: /^Orders/ }).click();
    await cart().getByRole("button", { name: "Cancel order" }).click();
    await cart().getByRole("button", { name: "Yes, cancel it" }).click();
    await cart().getByText(/^Cancelled at/).waitFor();
  });

  await step("Stop ends a reply, and the chat goes on", async () => {
    await page.getByRole("button", { name: "New chat" }).click();
    script.script({ text: "Let me think about that for you. ".repeat(20) });
    await say("tell me about south indian food");
    await page.getByRole("button", { name: "Stop" }).click();
    await page.getByText("Stopped.").waitFor();
    await new Promise((ok) => setTimeout(ok, 500));
    script.script({ fail: new Error("broken model") });
    await say("tell me about chinese food");
    await page.getByText("Something went wrong on our side.").waitFor();
    await shot("14-error");
    script.script({ text: "Chinese food here comes from three restaurants." });
    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByText("three restaurants").waitFor();
    await idle();
    assert.equal(await page.getByRole("article").filter({ hasText: "tell me about" }).count(), 1);
  });
  await step("edit the profile and create a token that works on /mcp", async () => {
    await page.getByRole("button", { name: "Edit profile" }).click();
    assert.equal(await page.getByLabel("Flat and street").inputValue(), "12, 4th Cross");
    await page.getByRole("button", { name: "Create a token" }).click();
    const token = (await page.locator("dd.font-mono").nth(1).textContent())!;
    const res = await fetch(`${url}/mcp`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }) });
    assert.match(await res.text(), /preview_order/);
    await page.getByRole("dialog").getByText("Jain", { exact: true }).click();
    await shot("15-profile");
    await page.getByRole("button", { name: "Save profile" }).click();
    await page.getByText("Jain, no peanut").waitFor();
  });

  await step("code inside a reply or a message is shown as text, never run", async () => {
    const attack = `<img src=x onerror="window.hacked=1"><script>window.hacked=1</script> [here](javascript:window.hacked=1)`;
    script.script({ text: `Hello ${attack}` });
    await say(`what is ${attack}`);
    await page.getByText("Hello <img src=x").waitFor();
    await page.getByText("what is <img src=x").first().waitFor();
    await idle();
    assert.equal(await page.evaluate("window.hacked"), undefined);
    assert.equal(await page.locator("img[src=x], a[href^=javascript]").count(), 0);
    const { "content-security-policy": policy, "x-frame-options": frame } = (await page.request.get(url)).headers();
    assert.match(policy!, /frame-ancestors 'none'/);
    assert.doesNotMatch(policy!.match(/script-src[^;]*/)![0], /unsafe/);
    assert.equal(frame, "DENY");
  });

  await step("on a phone, everything is reachable and nothing scrolls sideways", async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await noSideScroll();
    await page.getByRole("button", { name: "Chats and profile" }).click();
    await shot("16-phone-chats");
    await page.getByRole("button", { name: /show me some dosas/ }).click();
    await page.getByText("Order placed!").waitFor();
    await noSideScroll();
    await shot("17-phone-chat");
    await page.getByRole("button", { name: /^Cart, / }).click();
    await shot("18-phone-orders");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Chats and profile" }).click();
    await page.getByRole("button", { name: "Browse restaurants" }).click();
    await page.getByText("dishes that fit you").waitFor();
    await noSideScroll();
    await shot("19-phone-browse");
    await page.setViewportSize({ width: 1100, height: 800 });
    await noSideScroll();
    await shot("19b-tablet");
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await step("the page says when the server is away, and works again when it is back", async () => {
    await api.stop();
    await cart().getByText("Live updates paused").waitFor();
    await page.getByRole("button", { name: /^Add/ }).first().click();
    await page.getByText("Can't reach Twiggy right now").waitFor();
    await shot("20-offline");
    api = await start(config); // this time without a language model
    await cart().getByText("Live updates paused").waitFor({ state: "detached", timeout: 15_000 });
    await page.goto(url);
    await page.getByText("Genie is switched off on this server").waitFor();
    assert(await page.getByLabel("Message Genie").isDisabled());
    await shot("21-genie-off");
  });
  await step("log out", async () => {
    await page.getByRole("button", { name: "Log out" }).click();
    await page.getByRole("heading", { name: "Log in" }).waitFor();
    assert.equal((await page.request.get(`${url}/api/me`)).status(), 401);
  });
  assert.deepEqual(pageErrors, [], "the page threw errors");
  console.log("All browser checks passed.");
} catch (err) {
  failed = true;
  console.error("FAILED", err, pageErrors);
  await shot("failed").catch(() => undefined);
} finally {
  await browser.close();
  await api.stop().catch(() => undefined);
  await clone.drop();
  await dropTemplate();
}
process.exit(failed ? 1 : 0);
