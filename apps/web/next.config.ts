import type { NextConfig } from "next";

/** Read when the app is built, so set it before `npm run build:web`. */
const api = (process.env.API_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");

export default {
  // The browser only talks to this site. So the session cookie is first-party and no CORS is needed.
  rewrites: async () => [
    { source: "/api/:path*", destination: `${api}/api/:path*` },
    { source: "/mcp", destination: `${api}/mcp` },
  ],
  headers: async () => [{
    source: "/(.*)",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    ],
  }],
  poweredByHeader: false,
  // Both stop `next dev` from writing an AGENTS.md into the repository.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // `npm run typecheck` checks this app together with the rest of the repository.
  typescript: { ignoreBuildErrors: true },
} satisfies NextConfig;
