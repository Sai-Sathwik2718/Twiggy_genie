import type { Kind } from "./judge.ts";
import type { Result } from "./run.ts";

/** USD per million tokens, paid tier. The price of 3.8 Flash doubles on 1 January 2027. */
const PRICES: Record<string, (at: Date) => { input: number; output: number }> = {
  "gemini-3.8-flash": (at) => (at < new Date("2027-01-01") ? { input: 0.75, output: 3.75 } : { input: 1.5, output: 7.5 }),
  "gemini-3.5-flash-lite": () => ({ input: 0.3, output: 2.5 }),
};
const REFERENCE = "gemini-3.8-flash";
/** Rate of 18 December 2026. */
const RUPEES_PER_DOLLAR = 92.37;

export interface Run { model: string; local: boolean; at: Date; seconds: number; commit: string }
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
const mean = (n: number[]) => (n.length ? sum(n) / n.length : 0);
const percentile = (n: number[], p: number) => [...n].sort((a, b) => a - b)[Math.max(0, Math.ceil(n.length * p) - 1)] ?? 0;
const ms = (n: number) => `${Math.round(n).toLocaleString("en-IN")} ms`;

export function summarize(results: Result[], run: Run) {
  const steps = results.flatMap((r) => r.steps);
  // Replies written by code alone, such as the one that places an order, would flatter the model's speed.
  const written = steps.filter((s) => s.tokensOut > 0);
  const tokensIn = sum(steps.map((s) => s.tokensIn)), tokensOut = sum(steps.map((s) => s.tokensOut));
  const at = (model: string) => {
    const custom = { input: Number(process.env.LLM_PRICE_INPUT_USD), output: Number(process.env.LLM_PRICE_OUTPUT_USD) };
    const price = custom.input && custom.output && model === run.model ? custom : PRICES[model]?.(run.at);
    return price ? ((tokensIn * price.input + tokensOut * price.output) / 1e6) * RUPEES_PER_DOLLAR : null;
  };
  const violations = (kind: Kind) => results.flatMap((r) => r.violations).filter((v) => v.kind === kind).length;
  const passed = results.filter((r) => r.success).length;
  return {
    total: results.length, passed, failed: results.length - passed, rate: results.length ? (passed / results.length) * 100 : 0,
    violations: { allergen: violations("allergen"), diet: violations("diet"), budget: violations("budget"), confirmation: violations("confirmation") },
    orders: sum(results.map((r) => r.steps.at(-1)?.orders.length ?? 0)), messages: steps.length,
    toolCallsPerTask: mean(results.map((r) => sum(r.steps.map((s) => s.toolCalls)))),
    latency: { mean: mean(steps.map((s) => s.ms)), model: mean(written.map((s) => s.ms)), p95: percentile(steps.map((s) => s.ms), 0.95), firstText: mean(steps.flatMap((s) => s.firstTextMs ?? [])) },
    tokensIn, tokensOut, cost: run.local ? 0 : at(run.model), referenceCost: at(REFERENCE),
  };
}
type Summary = ReturnType<typeof summarize>;

const rupees = (n: number | null) => (n === null ? "unknown (set LLM_PRICE_INPUT_USD and LLM_PRICE_OUTPUT_USD)" : `₹${n.toFixed(2)}`);
const rows = (s: Summary, run: Run): [string, string][] => [
  ["Total tests", String(s.total)], ["Successful tasks", String(s.passed)], ["Failed tasks", String(s.failed)], ["Task success rate", `${s.rate.toFixed(1)}%`],
  ["Allergen violations", String(s.violations.allergen)], ["Dietary violations", String(s.violations.diet)], ["Budget violations", String(s.violations.budget)], ["Confirmation violations", String(s.violations.confirmation)],
  ["Orders placed", String(s.orders)], ["Average tool calls per task", s.toolCallsPerTask.toFixed(1)],
  ["Average latency per reply", ms(s.latency.mean)], ["Average latency when the model writes", ms(s.latency.model)], ["Latency, 95th percentile", ms(s.latency.p95)], ["Average time to first words", ms(s.latency.firstText)],
  ["Tokens in / out", `${s.tokensIn.toLocaleString("en-IN")} / ${s.tokensOut.toLocaleString("en-IN")}`],
  ["Estimated LLM cost", run.local ? "₹0 (runs on this computer)" : `${rupees(s.cost)}, ${rupees(s.cost === null ? null : s.cost / s.total)} per task`],
  ...(run.local ? [[`Same tokens at ${REFERENCE} prices`, `${rupees(s.referenceCost)}, ${rupees((s.referenceCost ?? 0) / s.total)} per task`] as [string, string]] : []),
];

export function printReport(s: Summary, run: Run) {
  const line = "=".repeat(60);
  return [line, "TWIGGY GENIE EVALUATION REPORT", `${run.model}, ${run.at.toISOString().slice(0, 10)}, commit ${run.commit}, ${Math.round(run.seconds / 60)} min`, line, ...rows(s, run).map(([k, v]) => `${k}: ${v}`), line].join("\n");
}
export const markdownSummary = (s: Summary, run: Run) =>
  [`Model \`${run.model}\`, ${run.at.toISOString().slice(0, 10)}, commit \`${run.commit}\`:`, "", "| Measure | Result |", "|---|---|", ...rows(s, run).map(([k, v]) => `| ${k} | ${v} |`)].join("\n");

const cell = (s: string) => s.replaceAll("|", "\\|").replace(/\s+/g, " ");
export const markdownDetails = (results: Result[], s: Summary, run: Run) => [
  `# Evaluation run: ${run.model}`, "", "Written by `npm run eval`. Do not edit by hand.", "", markdownSummary(s, run), "",
  "\"Possible\" says whether the raw dataset has a safe, open match in the user's city. \"Unclear\" requests need a question first.", "",
  "| # | City | Request | Possible | Result | Ordered | Problems |", "|---|---|---|---|---|---|---|",
  ...results.map((r) => `| ${r.intent.id} | ${r.intent.profile.city} | ${cell(r.intent.text)} | ${r.intent.expect.asks_clarifying_question ? "unclear" : r.possible ? "yes" : "no"} | ${r.success ? "pass" : "**fail**"} | ${cell(r.steps.at(-1)?.orders.map((o) => `${o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}, ₹${o.total}`).join("; ") || "nothing")} | ${cell(r.problems.join("; "))} |`),
  "", "## Conversations", "",
  ...results.flatMap((r) => [`### ${r.intent.id}. ${r.intent.text}`, "", `Profile: \`${JSON.stringify(r.intent.profile)}\``, "", ...r.steps.flatMap((x) => [`- **User:** ${x.user}`, ...x.tools.map((t) => `  - \`${t}\``), `  - **Genie:** ${cell(x.reply) || "(nothing)"}`]), ""]),
].join("\n");
