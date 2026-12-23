import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/client.ts";

export type Db = PrismaClient;

export function openDb(url = process.env.DATABASE_URL): Db {
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env and run: docker compose up -d --wait db");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 10 }) });
}
