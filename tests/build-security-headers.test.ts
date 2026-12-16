import { test } from "node:test";
import assert from "node:assert/strict";

// next.config.ts is CommonJS (module.exports at the bottom) and loads next-intl's plugin.
// We read the headers through the exported config object, the same way Next does.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const config = require("../next.config.ts") as { headers: () => Promise<Array<{ source: string; headers: Array<{ key: string; value: string }> }>> };

const EXPECTED_GLOBAL = [
  "Strict-Transport-Security",
  "X-Content-Type-Options",
  "Referrer-Policy",
  "X-Frame-Options",
  "Permissions-Policy",
  "Content-Security-Policy-Report-Only",
];

test("global security headers are present with expected names", async () => {
  const rules = await config.headers();
  const global = rules.find((r) => r.source === "/:path*");
  assert.ok(global, "expected a catch-all /:path* rule");
  const names = global.headers.map((h) => h.key);
  assert.deepEqual(names, EXPECTED_GLOBAL);
});

test("no header name is duplicated within any rule", async () => {
  const rules = await config.headers();
  for (const rule of rules) {
    const keys = rule.headers.map((h) => h.key.toLowerCase());
    assert.equal(new Set(keys).size, keys.length, `duplicate header in rule ${rule.source}`);
  }
});

test("HSTS, nosniff, referrer, framing and permissions values are the expected ones", async () => {
  const rules = await config.headers();
  const get = (key: string) => rules[0].headers.find((h) => h.key === key)?.value;
  assert.equal(get("Strict-Transport-Security"), "max-age=63072000; includeSubDomains");
  assert.equal(get("X-Content-Type-Options"), "nosniff");
  assert.equal(get("Referrer-Policy"), "strict-origin-when-cross-origin");
  assert.equal(get("X-Frame-Options"), "SAMEORIGIN");
  assert.match(get("Permissions-Policy") ?? "", /camera=\(\).*microphone=\(\).*geolocation=\(\)/);
});

test("CSP is report-only, not enforced, and covers the tracker and image origins", async () => {
  const previous = process.env.NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  let rules: Awaited<ReturnType<typeof config.headers>>;
  try {
    rules = await config.headers();
  } finally {
    (process.env as Record<string, string | undefined>).NODE_ENV = previous;
  }
  const headers = rules[0].headers;
  assert.equal(headers.filter((h) => /^Content-Security-Policy$/i.test(h.key)).length, 0);
  const csp = headers.find((h) => h.key === "Content-Security-Policy-Report-Only")?.value ?? "";
  for (const origin of ["https://www.googletagmanager.com", "https://connect.facebook.net", "https://analytics.tiktok.com", "https://www.clarity.ms", "https://res.cloudinary.com"]) {
    assert.ok(csp.includes(origin), `CSP missing ${origin}`);
  }
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(!csp.includes("'unsafe-eval'"), "unsafe-eval must not be in production CSP");
});

test("route-specific Permissions-Policy overrides come after the global rule", async () => {
  const rules = await config.headers();
  const globalIndex = rules.findIndex((r) => r.source === "/:path*");
  const inboxIndex = rules.findIndex((r) => r.source.startsWith("/dashboard/communication/inbox"));
  assert.ok(inboxIndex > globalIndex);
  const inbox = rules[inboxIndex].headers.find((h) => h.key === "Permissions-Policy")?.value ?? "";
  assert.match(inbox, /microphone=\(self\)/);
});
