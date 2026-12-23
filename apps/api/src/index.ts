import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { openDb } from "@twiggy/core";
import { createApp } from "./app.ts";
import { loadConfig, type Config } from "./config.ts";

export type { Config };

export async function start(config: Config) {
  const db = openDb(config.databaseUrl);
  if (!(await db.restaurant.count())) throw new Error("The database has no restaurants. Run: npm run db:migrate && npm run db:seed");
  const { app, shop, tokens } = createApp(db, config);
  const server = await new Promise<Server>((ok, fail) => {
    const s = app.listen(config.port, (err?: Error) => (err ? fail(err) : ok(s)));
  });
  await shop.simulator.start();
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`, db, shop, tokens,
    async stop() {
      shop.simulator.stop();
      server.closeAllConnections();
      await new Promise((ok) => server.close(ok));
      await db.$disconnect();
    },
  };
}

if (import.meta.main) {
  const running = await start(loadConfig());
  console.log(`Twiggy API on ${running.url}, MCP at ${running.url}/mcp`);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void running.stop().finally(() => process.exit(0)));
}
