import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import express, { type RequestHandler } from "express";

/** Where `npm run build:web` puts the web app. */
export const WEB_DIR = fileURLToPath(new URL("../../web/out/", import.meta.url));

/** Serves the built web app, or null when it has not been built. */
export function webApp(dir: string): RequestHandler | null {
  if (!existsSync(join(dir, "index.html"))) return null;
  // Next.js puts small scripts in its pages. Listing their hashes lets exactly those run, and no injected one.
  const scripts = readdirSync(dir).filter((f) => f.endsWith(".html")).flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/<script(?![^>]*\ssrc=)[^>]*>([^]*?)<\/script>/g)].map((m) => m[1]!));
  const hashes = [...new Set(scripts.map((s) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`))];
  const policy = [
    "default-src 'self'", `script-src 'self' ${hashes.join(" ")}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join("; ");
  return express.static(dir, {
    extensions: ["html"],
    setHeaders(res, path) {
      res.setHeader("Content-Security-Policy", policy);
      res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
      // The names of these files change whenever their content does.
      res.setHeader("Cache-Control", path.includes(`${sep}_next${sep}static${sep}`) ? "public, max-age=31536000, immutable" : "no-cache");
    },
  });
}
