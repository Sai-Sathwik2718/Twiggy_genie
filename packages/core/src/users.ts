import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Db } from "./db.ts";
import { DomainError } from "./errors.ts";
import type { User } from "./generated/client.ts";
import { locate, normalizeCity } from "./geo.ts";
import { normalizeAllergens } from "./safety/allergens.ts";
import { normalizeDiet } from "./safety/guardrails.ts";

export type { User };
export interface ProfileInput { diet: string; allergens?: string[]; city?: string; area?: string; address?: string; budget?: number | null }

const argon2Async = promisify(argon2);
// OWASP's recommended minimum for Argon2id: 19 MiB, 2 passes.
const derive = (password: string, nonce: Buffer) =>
  argon2Async("argon2id", { message: password, nonce, parallelism: 1, tagLength: 32, memory: 19_456, passes: 2 }) as Promise<Buffer>;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `argon2id$${salt.toString("base64url")}$${(await derive(password, salt)).toString("base64url")}`;
}
async function passwordMatches(password: string, stored: string) {
  const [, salt, key] = stored.split("$");
  return timingSafeEqual(await derive(password, Buffer.from(salt!, "base64url")), Buffer.from(key!, "base64url"));
}

function profileColumns(p: ProfileInput) {
  const city = normalizeCity(p.city ?? "Bengaluru");
  const { area, lat, lng } = locate(city, p.area);
  const street = p.address?.trim();
  return {
    diet: normalizeDiet(p.diet), allergens: normalizeAllergens(p.allergens ?? []), city, lat, lng,
    address: `${street ? `${street}, ` : ""}${area}, ${city}`, budget: p.budget ?? null,
  };
}

const isUniqueViolation = (err: unknown) => (err as { code?: string }).code === "P2002";

export async function signUp(db: Db, input: { email: string; password: string; name: string; profile: ProfileInput }): Promise<User> {
  const data = { email: input.email.trim().toLowerCase(), name: input.name.trim(), ...profileColumns(input.profile), cart: { create: {} } };
  try {
    return await db.user.create({ data: { ...data, passwordHash: await hashPassword(input.password) } });
  } catch (err) {
    if (isUniqueViolation(err)) throw new DomainError("EMAIL_TAKEN", "An account with this email already exists.", 409);
    throw err;
  }
}

/** A fresh user on every call, with no email or password, so it can only be used through its token. */
export const createEvalUser = (db: Db, profile: ProfileInput): Promise<User> =>
  db.user.create({ data: { name: "Eval user", ...profileColumns(profile), cart: { create: {} } } });

let decoy: Promise<string> | undefined;
export async function logIn(db: Db, email: string, password: string): Promise<User> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  // An unknown email costs the same time as a wrong password, so neither can be guessed from timing.
  const ok = await passwordMatches(password, user?.passwordHash ?? (await (decoy ??= hashPassword(randomBytes(16).toString("hex")))));
  if (!user?.passwordHash || !ok) throw new DomainError("BAD_CREDENTIALS", "Wrong email or password.", 401);
  return user;
}

export const updateProfile = (db: Db, userId: string, profile: ProfileInput): Promise<User> =>
  db.user.update({ where: { id: userId }, data: profileColumns(profile) });

/** Invalidates every token issued to this user so far. */
export const revokeTokens = (db: Db, userId: string) => db.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });

export const publicUser = (u: User) => ({
  id: u.id, email: u.email, name: u.name, diet: u.diet, allergens: u.allergens, city: u.city, address: u.address, budget: u.budget,
});
