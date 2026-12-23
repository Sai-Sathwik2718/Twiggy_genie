import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { openDb, seedCatalogue } from "@twiggy/core";
import { loadDataset } from "../../scripts/dataset.ts";
import { ADMIN_URL, adminSql, databaseUrl, TEMPLATE } from "./db.ts";

/** Builds one migrated and seeded database. Each test file then clones it, which takes milliseconds. */
export default async function setup() {
  await adminSql(`DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`, `CREATE DATABASE ${TEMPLATE}`).catch((err) => {
    throw new Error(`Tests need Postgres at ${ADMIN_URL.replace(/:[^:@/]+@/, ":***@")}. Run: npm run db:up`, { cause: err });
  });
  const core = fileURLToPath(new URL("../../packages/core/", import.meta.url));
  const cli = createRequire(`${core}package.json`).resolve("prisma/build/index.js");
  if (!existsSync(cli)) throw new Error("prisma is not installed");
  execFileSync(process.execPath, [cli, "migrate", "deploy"], { cwd: core, env: { ...process.env, DATABASE_URL: databaseUrl(TEMPLATE) }, stdio: "pipe" });
  const db = openDb(databaseUrl(TEMPLATE));
  await seedCatalogue(db, loadDataset());
  await db.$disconnect();
  return () => adminSql(`DROP DATABASE IF EXISTS ${TEMPLATE} WITH (FORCE)`);
}
