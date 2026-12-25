/**
 * Runs the sample intents end to end against the real server, database and language model, and reports what happened.
 *   npm run eval                    all 40 intents
 *   npm run eval -- --ids 1,6,39    only these
 *   npm run eval -- --heldout       20 requests that Genie was not developed against
 *   npm run eval -- --parallel 4    several users at once, for a hosted model
 *   npm run eval -- --pause 20      waits 20 seconds between tasks, for a free model with a limit per minute
 *   npm run eval -- --save          also writes docs/eval/<model>.md and the table in the README
 * Uses the LLM_* settings and a throwaway database. Needs: npm run db:up
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { MODEL_DOWN, OpenAiCompatibleModel } from "@twiggy/agent";
import { loadConfig } from "../apps/api/src/config.ts";
import { loadDataset } from "./dataset.ts";
import { markdownDetails, markdownSummary, printReport, summarize, type Run } from "./eval/report.ts";
import type { Result } from "./eval/run.ts";

process.env.TEST_TEMPLATE = "twiggy_eval_template";
const { default: setup } = await import("../tests/support/global-setup.ts");
const { cloneDb } = await import("../tests/support/db.ts");
const { start } = await import("../apps/api/src/index.ts");
const { runIntent } = await import("./eval/run.ts");
const { heldOut } = await import("./eval/heldout.ts");

const { values: args } = parseArgs({ options: { ids: { type: "string" }, parallel: { type: "string", default: "1" }, pause: { type: "string", default: "0" }, save: { type: "boolean", default: false }, heldout: { type: "boolean", default: false } } });
const wanted = args.ids?.split(",").map(Number);
const intents = (args.heldout ? heldOut.map((h) => h.intent) : loadDataset().intents).filter((i) => !wanted || wanted.includes(i.id));
if (!intents.length) throw new Error("No intent has one of these ids.");
if (args.save && intents.length < (args.heldout ? heldOut.length : 25)) throw new Error("Only runs of at least 25 intents, or of all held-out requests, are saved.");

const config = loadConfig();
if (!config.llm) throw new Error("The evaluation needs a language model. Set LLM_API_KEY in .env, or point LLM_BASE_URL at a local one.");
const { model } = config.llm;
await new OpenAiCompatibleModel(config.llm).chat({ messages: [{ role: "user", content: "Say ok." }], tools: [], onText: () => {} }).catch((err) => {
  throw new Error(`The language model does not answer, so nothing was evaluated: ${err.message}`);
});

const root = new URL("../", import.meta.url);
const git = (...a: string[]) => execFileSync("git", a, { cwd: fileURLToPath(root), encoding: "utf8" }).trim();
const began = Date.now();
const dropTemplate = await setup();
const clone = await cloneDb();
const server = await start({ ...config, port: 0, databaseUrl: clone.url });
const results: Result[] = [];
const local = /^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(config.llm.baseUrl);
// Read before the first intent, so that it names the code that ran.
const commit = git("rev-parse", "--short", "HEAD") + (git("status", "--porcelain", "--", "apps", "packages", "scripts") ? " with local changes" : "");
mkdirSync(new URL(".data/", root), { recursive: true });
/** Written after every intent, so that an interrupted run can still be read. */
function report() {
  results.sort((a, b) => a.intent.id - b.intent.id);
  const run: Run = { model, local, at: new Date(), seconds: (Date.now() - began) / 1000, commit };
  const summary = summarize(results, run);
  const details = markdownDetails(results, summary, run);
  writeFileSync(new URL(".data/eval-last.md", root), details);
  return { run, summary, details };
}
let failure: unknown;
try {
  const queue = [...intents];
  let down = 0;
  await Promise.all(Array.from({ length: Math.max(1, Number(args.parallel)) }, async () => {
    for (let intent = queue.shift(); intent; intent = queue.shift()) {
      if (results.length) await new Promise((ok) => setTimeout(ok, Number(args.pause) * 1000));
      const h = args.heldout ? heldOut.find((x) => x.intent === intent) : undefined;
      const r = await runIntent(server.url, intent, h?.plan, h?.sent);
      results.push(r);
      report();
      console.log(`${r.success ? "pass" : "FAIL"}  ${String(intent.id).padStart(2)}  ${intent.text} (${intent.profile.city})  ${Math.round(r.steps.reduce((n, s) => n + s.ms, 0) / 1000)} s${r.problems.map((p) => `\n          ${p}`).join("")}`);
      down = r.steps.some((s) => s.reply.includes(MODEL_DOWN)) ? down + 1 : 0;
      if (down >= 3) throw new Error("The language model failed in three tasks in a row, so the run was stopped. Nothing was saved.");
    }
  }));
} catch (err) {
  failure = err;
} finally {
  await server.stop();
  await clone.drop();
  await dropTemplate();
}
if (failure) throw failure;

const { run, summary, details } = report();
console.log(`\n${printReport(summary, run)}`);
console.log("Every conversation: .data/eval-last.md");
if (args.save) {
  mkdirSync(new URL("docs/eval/", root), { recursive: true });
  const set = args.heldout ? "heldout" : "eval";
  const file = `docs/eval/${args.heldout ? "heldout-" : ""}${model.replace(/[^\w.-]+/g, "-")}.md`;
  writeFileSync(new URL(file, root), details);
  const readme = readFileSync(new URL("README.md", root), "utf8");
  const block = new RegExp(`(<!-- ${set}:start -->)[^]*(<!-- ${set}:end -->)`);
  if (!block.test(readme)) throw new Error("README.md has lost its eval markers.");
  writeFileSync(new URL("README.md", root), readme.replace(block, (_, a, b) => `${a}\n${markdownSummary(summary, run)}\n\nEvery conversation: [${file}](${file})\n${b}`));
  console.log(`Saved ${file} and the README table.`);
}
