/**
 * Checks every package in package-lock.json against the public OSV vulnerability database (osv.dev).
 * Unlike `npm audit` it works with any npm mirror. It sends only names and versions of public packages.
 */
import { readFileSync } from "node:fs";

interface Locked { name?: string; version?: string; link?: boolean; dev?: boolean }
const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8")).packages as Record<string, Locked>;
const packages = [...new Map(Object.entries(lock)
  .filter(([path, p]) => path.includes("node_modules/") && !p.link && p.version)
  .map(([path, p]) => ({ name: p.name ?? path.split("node_modules/").at(-1)!, version: p.version! }))
  .map((p) => [`${p.name}@${p.version}`, p])).values()];

async function lookUp(list: { name: string; version: string }[]): Promise<string[][]> {
  const res = await fetch("https://api.osv.dev/v1/querybatch", {
    method: "POST", signal: AbortSignal.timeout(30_000), body: JSON.stringify({ queries: list.map(({ name, version }) => ({ package: { ecosystem: "npm", name }, version })) }),
  });
  if (!res.ok) throw new Error(`osv.dev answered ${res.status}`);
  const { results } = (await res.json()) as { results: { vulns?: { id: string }[] }[] };
  if (results.length !== list.length) throw new Error("osv.dev left out some packages");
  return results.map((r) => (r.vulns ?? []).map((v) => v.id));
}

// The last one is an old version with known problems. If it comes back clean, the check itself is broken.
const found = await lookUp([...packages, { name: "lodash", version: "4.17.4" }]);
if (!found.pop()!.length) throw new Error("The check does not work: it missed a known vulnerability.");
const bad = packages.flatMap((p, i) => found[i]!.map((id) => `${p.name} ${p.version}: https://osv.dev/${id}`));
console.log(bad.length ? bad.join("\n") : `No known vulnerabilities in ${packages.length} packages.`);
process.exitCode = bad.length ? 1 : 0;
