import { Commerce, createEvalUser, DomainError, type OrderOptions, type ProfileInput } from "@twiggy/core";
import { afterAll, beforeAll } from "vitest";
import { cloneDb } from "./db.ts";

/** A Commerce instance on a private database, for the lifetime of one test file. */
export function useShop(options: Partial<OrderOptions> = {}) {
  const ctx = {} as { shop: Commerce; user: (p?: Partial<ProfileInput>) => ReturnType<typeof createEvalUser> };
  let drop: () => Promise<void>;
  beforeAll(async () => {
    const clone = await cloneDb();
    drop = clone.drop;
    ctx.shop = new Commerce(clone.db, options);
    ctx.user = (p = {}) => createEvalUser(clone.db, { diet: "nonveg", city: "Bengaluru", ...p });
  });
  afterAll(async () => {
    ctx.shop?.simulator.stop();
    await drop?.();
  });
  return ctx;
}

/** Resolves to the refusal code, or "NO ERROR" when the call wrongly succeeds. */
export const codeOf = (p: Promise<unknown>) =>
  p.then(() => "NO ERROR", (e) => {
    if (e instanceof DomainError) return e.code;
    throw e;
  });
