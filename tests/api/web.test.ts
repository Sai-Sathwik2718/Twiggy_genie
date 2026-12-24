import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { createHash } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { request, useServer } from "../support/server.ts";

const dir = mkdtempSync(join(tmpdir(), "twiggy-web-")) + sep;
mkdirSync(join(dir, "_next", "static"), { recursive: true });
writeFileSync(join(dir, "index.html"), `<title>Twiggy</title><script src="/_next/static/a.js"></script><script>start()</script>`);
writeFileSync(join(dir, "_next", "static", "a.js"), "1");
const s = useServer({ webDir: dir });
afterAll(() => rmSync(dir, { recursive: true }));

describe("the web app on the API's address", () => {
  it("is served with a policy that names each script in the page, and no others", async () => {
    const r = await request(s.url, "GET", "/");
    expect(r.text).toContain("Twiggy");
    const policy = r.headers.get("content-security-policy")!;
    expect(policy).toContain(`script-src 'self' 'sha256-${createHash("sha256").update("start()").digest("base64")}';`);
    expect(r.headers.get("cache-control")).toBe("no-cache");
    expect((await request(s.url, "GET", "/_next/static/a.js")).headers.get("cache-control")).toContain("immutable");
  });
  it("does not hide the API, and serves nothing outside its folder", async () => {
    expect((await request(s.url, "GET", "/api/me")).status).toBe(401);
    expect((await request(s.url, "POST", "/mcp", { body: {} })).status).toBe(401);
    for (const path of ["/nope", "/..%2f..%2fpackage.json", "/%2e%2e/package.json"]) expect((await request(s.url, "GET", path)).status, path).toBeGreaterThanOrEqual(400);
  });
});
