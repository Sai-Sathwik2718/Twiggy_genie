/**
 * Starts everything for production: updates the database if needed, then serves the site, /api and /mcp on PORT.
 * Safe to run on every start and by several servers at once.
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { openDb } from "@twiggy/core";

const core = fileURLToPath(new URL("../packages/core/", import.meta.url));

/** Asked directly, because starting Prisma's command-line tool takes far longer than the answer on a small server. */
async function pendingMigrations(): Promise<string[]> {
  const wanted = readdirSync(`${core}prisma/migrations`, { withFileTypes: true }).filter((f) => f.isDirectory()).map((f) => f.name);
  const db = openDb();
  try {
    const [known] = await db.$queryRaw<{ yes: boolean }[]>`SELECT to_regclass('_prisma_migrations') IS NOT NULL AS yes`;
    if (!known!.yes) return wanted;
    const done = await db.$queryRaw<{ name: string }[]>`SELECT migration_name AS name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
    return wanted.filter((name) => !done.some((d) => d.name === name));
  } finally {
    await db.$disconnect();
  }
}

const pending = await pendingMigrations();
if (pending.length) {
  console.log(`Updating the database: ${pending.join(", ")}`);
  execFileSync(process.execPath, [createRequire(`${core}package.json`).resolve("prisma/build/index.js"), "migrate", "deploy"], { cwd: core, stdio: "inherit" });
}
await import("./seed.ts");
const { main } = await import("../apps/api/src/index.ts");
await main();
