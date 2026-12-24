import type { NextConfig } from "next";

/** Read when the app is built, so set it before `npm run build:web`. */
const api = (process.env.API_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");

/** Only this site's own files run here, and no other site can frame it. Next.js puts small scripts in the page, so inline ones are allowed. */
const policy = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`, "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");

export default {
  // The browser only talks to this site. So the session cookie is first-party and no CORS is needed.
  rewrites: async () => [
    { source: "/api/:path*", destination: `${api}/api/:path*` },
    { source: "/mcp", destination: `${api}/mcp` },
  ],
  headers: async () => [{
    source: "/(.*)",
    headers: [
      { key: "Content-Security-Policy", value: policy },
      { key: "Strict-Transport-Security", value: "max-age=31536000" }, // browsers ignore it over plain http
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
