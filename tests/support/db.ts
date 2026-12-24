import { randomBytes } from "node:crypto";
import { openDb, type Db } from "@twiggy/core";

export const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgresql://twiggy:twiggy@127.0.0.1:5433/postgres";
/** The browser test uses its own, so that it can run next to the other tests. */
export const TEMPLATE = process.env.TEST_TEMPLATE ?? "twiggy_test_template";

export function databaseUrl(name: string) {
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  return url.toString();
}

export async function adminSql(...statements: string[]) {
  const admin = openDb(ADMIN_URL);
  try {
    for (const s of statements) await admin.$executeRawUnsafe(s);
  } finally {
    await admin.$disconnect();
  }
}

/** A private copy of the seeded database. Never touches the development database. */
export async function cloneDb(): Promise<{ db: Db; url: string; drop: () => Promise<void> }> {
  const name = `twiggy_test_${randomBytes(6).toString("hex")}`;
  // Postgres copies a template for one client at a time, so parallel files wait for each other here.
  await adminSqlLocked(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE}`);
  const url = databaseUrl(name);
  const db = openDb(url);
  return {
    db, url,
    drop: async () => {
      await db.$disconnect();
      await adminSql(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
    },
  };
}

async function adminSqlLocked(sql: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await adminSql(sql);
    } catch (err) {
      if (attempt >= 20 || !/being accessed by other users|55006/.test(String(err))) throw err;
      await new Promise((ok) => setTimeout(ok, 100 + Math.random() * 200));
    }
  }
}
