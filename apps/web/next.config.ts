import type { NextConfig } from "next";

const shared: NextConfig = {
  // Both stop `next dev` from writing an AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // `npm run typecheck` checks this app together with the rest of the repository.
  typescript: { ignoreBuildErrors: true },
};
const api = (process.env.API_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");

/**
 * The page is the same for everyone, so it is built into plain files that the API serves. The site, /api and /mcp
 * share one address: the session cookie is first-party and no CORS is needed. `next dev` forwards to the API instead.
 */
export default (process.env.NODE_ENV === "production"
  ? { ...shared, output: "export" }
  : { ...shared, rewrites: async () => [{ source: "/api/:path*", destination: `${api}/api/:path*` }, { source: "/mcp", destination: `${api}/mcp` }] }) satisfies NextConfig;
