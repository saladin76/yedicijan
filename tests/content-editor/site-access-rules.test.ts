// IP/country access rules for /dashboard/security, ported from Minber al-Aqsa's
// tests/content-editor/dashboard-access-security.test.ts (owner decision 2026-12-01) and adapted to
// Yedicihan: fail-open everywhere, payment callbacks / cron / webhooks never checked, emergency
// switch untouched, gateway overrides not ported.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { createHash } from "node:crypto";
import * as policy from "../../lib/site-security/policy";
import * as apiAuth from "../../lib/dashboard/api-auth";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
function load(file: string, dependencies: Row): Row {
  const loaded = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new vm.Script(source).runInNewContext({
    module: loaded,
    exports: loaded.exports,
    Date, URL, Headers, Error, Promise, AbortController, AbortSignal, setTimeout, clearTimeout,
    console: { error() {}, warn() {} },
    process: { env: {} },
    require: (id: string) => {
      assert.ok(id in dependencies, id);
      return dependencies[id];
    },
  });
  return loaded.exports;
}
const json = {
  NextResponse: { json: (body: unknown, init: Row = {}) => ({ body, status: init.status || 200 }) },
};
const rule = (extra: Partial<policy.AccessRule>): policy.AccessRule => ({
  id: "rule", kind: "IP", value: "203.0.113.0/24", action: "BLOCK", reason: "fixture", enabled: true,
  updatedAt: "2026-10-31T00:00:00Z", ...extra,
});

test("access policy normalizes valid IPv4/IPv6 and ignores forged provider headers", () => {
  assert.equal(policy.canonicalNetwork(" ::ffff:203.0.113.7 "), "203.0.113.7");
  assert.equal(policy.canonicalNetwork("2001:0db8:0000::1/64"), "2001:db8::1/64");
  for (const input of ["1.2.3.999", "127.0.0.1/33", "::1/129", "fe80::1%eth0", "1.2.3.4/24/2"])
    assert.equal(policy.canonicalNetwork(input), null, input);
  assert.equal(policy.securityClientIp(new Headers({ "cf-connecting-ip": "203.0.113.8", "x-forwarded-for": "203.0.113.8" })), null);
  assert.equal(policy.securityClientIp(new Headers({ "x-real-ip": "203.0.113.7", "cf-connecting-ip": "203.0.113.8" })), "203.0.113.7");
  assert.equal(policy.matchesNetwork("203.0.113.88", "203.0.113.0/24"), true);
  assert.equal(policy.matchesNetwork("2001:db8::8", "2001:db8::/64"), true);
  assert.equal(policy.matchesNetwork("203.0.114.8", "203.0.113.0/24"), false);
});

test("IP exceptions, country rules and expiry use the same access semantics", () => {
  const blockedCountry = rule({ id: "country", kind: "COUNTRY", value: "TR" }),
    allowIp = rule({ id: "allow", value: "203.0.113.7", action: "ALLOW" });
  assert.equal(policy.accessDecision([blockedCountry, rule({}), allowIp], "203.0.113.7", "TR").blocked, false);
  assert.equal(policy.accessDecision([blockedCountry], "203.0.113.8", "TR").blocked, true);
  assert.equal(policy.accessDecision([blockedCountry], "203.0.113.8", null).blocked, false);
  assert.equal(policy.accessDecision([rule({ expiresAt: "2020-01-01T00:00:00Z" })], "203.0.113.8", null).blocked, false);
  assert.equal(policy.accessDecision([rule({ enabled: false })], "203.0.113.8", null).blocked, false);
  assert.equal(
    policy.accessDecision([rule({}), rule({ kind: "COUNTRY", value: "TR", action: "ALLOW" })], "203.0.113.8", "TR").blocked,
    true,
    "explicit IP block overrides country-wide allow",
  );
  assert.equal(policy.accessDecision([], "203.0.113.8", "TR").blocked, false, "no rules, nothing blocked");
});

test("payment routes, cron, webhooks, dashboard, sign-in and admin APIs are never checked", () => {
  for (const path of [
    "/dashboard/security", "/auth/signin", "/api/auth/session", "/api/admin/site-security",
    "/api/albaraka/3d/callback", "/api/albaraka/3d/initiate", "/api/albaraka/anything/else",
    "/api/payfor/3dpay/ok", "/api/payfor/3dpay/fail", "/api/payfor/3dpay/initiate",
    "/api/cron/communication-run-due", "/api/webhooks/whatsapp", "/api/telegram/webhook", "/_next/static/x.js",
  ])
    assert.equal(policy.isAccessCheckSkippedPath(path), true, path);
  for (const path of ["/ar", "/tr/campaign/abc", "/api/donations", "/api/cart/payment"])
    assert.equal(policy.isAccessCheckSkippedPath(path), false, path);
  // The emergency switch's own exemptions are unchanged.
  assert.equal(policy.isSecurityExemptPath("/api/albaraka/3d/initiate"), false);
});

function requestModule(state: { rules: () => Promise<policy.AccessRule[]>; lookups: number; reads: number; visits: Row[] }) {
  return import("next/server").then(({ NextResponse }) =>
    load("lib/site-security/request.ts", {
      "next/server": { NextResponse },
      "next-auth/jwt": { getToken: async () => ({ sub: "verified-member" }) },
      "./store": {
        accessRules: async () => { state.reads++; return state.rules(); },
        recordSiteVisitor: async (value: Row) => { state.visits.push(value); },
      },
      "./policy": policy,
      "@/lib/geo/ip-lookup": { lookupIpGeo: async () => { state.lookups++; return { countryCode: "TR" }; } },
    }),
  );
}
const PATHS = ["/", "/ar", "/tr/campaign/abc", "/api/donations", "/api/cart/payment", "/api/global-settings"];
const SKIPPED = ["/api/albaraka/3d/callback", "/api/albaraka/3d/initiate", "/api/payfor/3dpay/ok", "/api/payfor/3dpay/fail",
  "/api/cron/communication-run-due", "/api/webhooks/whatsapp", "/dashboard", "/api/admin/site-security"];

test("with no rules every request passes unchanged, and nothing is geolocated", async () => {
  const { NextRequest } = await import("next/server");
  const state = { rules: async () => [] as policy.AccessRule[], lookups: 0, reads: 0, visits: [] as Row[] };
  const api = await requestModule(state);
  const work: Promise<unknown>[] = [];
  const event = { waitUntil: (p: Promise<unknown>) => work.push(p) };
  for (const method of ["GET", "POST"])
    for (const path of [...PATHS, ...SKIPPED])
      assert.equal(
        await api.checkSiteAccess(new NextRequest("https://fixture.example" + path, { method, headers: { "x-real-ip": "203.0.113.7" } }), event),
        null,
        `${method} ${path}`,
      );
  await Promise.all(work);
  assert.equal(state.lookups, 0);
  // Page visits are logged in the background (waitUntil); the member id comes from the session.
  assert.ok(state.visits.length > 0);
  assert.equal(state.visits[0].userId, "verified-member");
});

test("excluded paths never read the rules, even when a rule would block the address", async () => {
  const { NextRequest } = await import("next/server");
  const state = { rules: async () => [rule({}), rule({ id: "c", kind: "COUNTRY", value: "TR" })], lookups: 0, reads: 0, visits: [] as Row[] };
  const api = await requestModule(state);
  const event = { waitUntil: () => {} };
  for (const path of SKIPPED)
    assert.equal(
      await api.checkSiteAccess(new NextRequest("https://fixture.example" + path, { method: "POST", headers: { "x-real-ip": "203.0.113.7" } }), event),
      null,
      path,
    );
  assert.equal(state.reads, 0);
  assert.equal(state.lookups, 0);
  assert.equal(state.visits.length, 0);
  // The same address is refused on a public API and page.
  const api403 = await api.checkSiteAccess(new NextRequest("https://fixture.example/api/donations", { method: "POST", headers: { "x-real-ip": "203.0.113.7" } }), event);
  assert.equal(api403.status, 403);
  const page403 = await api.checkSiteAccess(new NextRequest("https://fixture.example/ar", { headers: { "x-real-ip": "203.0.113.7" } }), event);
  assert.equal(page403.status, 403);
});

test("any failure fails open: rule read error, a thrown error, unknown country, no client IP", async () => {
  const { NextRequest } = await import("next/server");
  const req = (path = "/ar", ip: string | null = "203.0.113.7") =>
    new NextRequest("https://fixture.example" + path, { headers: ip ? { "x-real-ip": ip } : {} });
  const event = { waitUntil: () => {} };
  const failing = await requestModule({ rules: async () => { throw new Error("db down"); }, lookups: 0, reads: 0, visits: [] });
  assert.equal(await failing.checkSiteAccess(req(), event), null);
  assert.equal(await failing.checkSiteAccess(req("/api/donations"), event), null);
  const blocking = await requestModule({ rules: async () => [rule({})], lookups: 0, reads: 0, visits: [] });
  assert.equal(await blocking.checkSiteAccess(req("/ar", null), event), null, "no trusted client IP");
  // A broken request object never escapes as an error.
  assert.equal(await blocking.checkSiteAccess({ nextUrl: null } as never, event), null);
  // A country rule with no country answer lets the visitor in.
  const { NextResponse } = await import("next/server");
  const noGeo = load("lib/site-security/request.ts", {
    "next/server": { NextResponse },
    "next-auth/jwt": { getToken: async () => null },
    "./store": { accessRules: async () => [rule({ kind: "COUNTRY", value: "TR" })], recordSiteVisitor: async () => {} },
    "./policy": policy,
    "@/lib/geo/ip-lookup": { lookupIpGeo: async () => { throw new Error("geo down"); } },
  });
  assert.equal(await noGeo.checkSiteAccess(req(), event), null);
});

test("a slow geolocation answer is capped and then lets the visitor in", async () => {
  const { NextRequest, NextResponse } = await import("next/server");
  const api = load("lib/site-security/request.ts", {
    "next/server": { NextResponse },
    "next-auth/jwt": { getToken: async () => null },
    "./store": { accessRules: async () => [rule({ kind: "COUNTRY", value: "TR" })], recordSiteVisitor: async () => {} },
    "./policy": policy,
    "@/lib/geo/ip-lookup": { lookupIpGeo: () => new Promise(() => {}) },
  });
  const started = Date.now();
  assert.equal(await api.checkSiteAccess(new NextRequest("https://fixture.example/api/donations", { headers: { "x-real-ip": "203.0.113.9" } })), null);
  assert.ok(Date.now() - started < api.COUNTRY_WAIT_MS + 500);
});

test("middleware: lazy fail-open check, Node runtime, payment/cron/webhook APIs outside the matcher", () => {
  const mw = fs.readFileSync("middleware.ts", "utf8");
  assert.match(mw, /import\('@\/lib\/site-security\/request'\)\s*\.then\(\(m\) => m\.checkSiteAccess\(req, event\)\)\s*\.catch\(\(\) => null\)/);
  assert.match(mw, /runtime: 'nodejs'/);
  const apiMatcher = mw.match(/'\/api\/\(\(\?!([^)]*)\)\.\*\)'/);
  assert.ok(apiMatcher, "api matcher");
  for (const prefix of ["albaraka", "payfor", "cron", "webhooks", "auth", "admin"])
    assert.ok(apiMatcher![1].split("|").includes(prefix), prefix);
  for (const path of ["/api/albaraka/3d/callback", "/api/payfor/3dpay/ok", "/api/cron/x", "/api/webhooks/whatsapp"])
    assert.equal(new RegExp("^/api/(?!" + apiMatcher![1] + ")").test(path), false, path);
  assert.equal(new RegExp("^/api/(?!" + apiMatcher![1] + ")").test("/api/donations"), true);
  // Public APIs only get the access check; the locale logic still never touches them.
  assert.match(mw, /if \(\/\^\\\/api\(\?:\\\/\|\$\)\/\.test\(req\.nextUrl\.pathname\)\) return NextResponse\.next\(\);/);
  assert.ok(mw.indexOf("siteAccessDenied(req, event)") < mw.indexOf("localizedResponse(req)"), "access check runs first");
  // Rules cache: a request waits at most a short time for the database.
  const store = fs.readFileSync("lib/site-security/store.ts", "utf8");
  assert.match(store, /RULES_WAIT_MS = 400/);
  assert.match(store, /if \(stale\) return stale\.rules;/);
  // The emergency switch is not moved into the middleware.
  assert.doesNotMatch(mw, /emergency/);
});

test("security administration rejects staff before reading IPs or writing rules", async () => {
  let calls = 0;
  const prisma = { $runCommandRaw: async () => { calls++; throw Error("not reached"); } };
  const api = load("app/api/admin/site-security/route.ts", {
    "next/server": json,
    "next-auth": { getServerSession: async () => ({ user: { id: "staff", role: "STAFF" } }) },
    zod: { z },
    "node:crypto": { createHash },
    "libphonenumber-js": { getCountries: () => ["TR", "PS"] },
    "@/app/api/auth/[...nextauth]/options": {},
    "@/lib/dashboard/api-auth": apiAuth,
    "@/lib/prisma": { prisma },
    "@/lib/audit-log": {},
    "@/lib/site-security/policy": policy,
    "@/lib/site-security/store": {},
  });
  for (const method of ["GET", "POST", "DELETE"])
    assert.equal((await api[method]({ json: async () => assert.fail("must authorize first") })).status, 403);
  assert.equal(calls, 0);
});

test("administrator access rules validate addresses and countries and disable rules with a revision check instead of deleting them", async () => {
  const commands: Row[] = [];
  let matched = 0, clears = 0;
  const api = load("app/api/admin/site-security/route.ts", {
    "next/server": json,
    "next-auth": { getServerSession: async () => ({ user: { id: "operator", role: "ADMIN" } }) },
    zod: { z },
    "node:crypto": { createHash },
    "libphonenumber-js": { getCountries: () => ["TR", "PS"] },
    "@/app/api/auth/[...nextauth]/options": {},
    "@/lib/dashboard/api-auth": apiAuth,
    "@/lib/prisma": { prisma: { $runCommandRaw: async (command: Row) => { commands.push(command); return { ok: 1, n: matched }; } } },
    "@/lib/audit-log": { queueAuditLog() {}, auditActorFromDashboardSession: () => ({ actorId: "operator" }) },
    "@/lib/site-security/policy": policy,
    "@/lib/site-security/store": { RULES_COLLECTION: "SiteAccessRule", clearAccessRulesCache: () => clears++ },
  });
  const request = (body: Row) => ({ json: async () => body }),
    base = { kind: "IP", value: "203.0.113.7", action: "BLOCK", reason: "Fixture protection", expiresInHours: 24 };
  for (const body of [{ ...base, value: "203.0.113.7/33" }, { ...base, kind: "COUNTRY", value: "ZZ" }, { ...base, reason: "" }])
    assert.equal((await api.POST(request(body))).status, 400);
  assert.equal(commands.length, 0);
  assert.equal((await api.POST(request(base))).status, 200);
  assert.equal(commands[0].updates[0].u.$set.value, "203.0.113.7");
  assert.equal(commands[0].updates[0].u.$set.enabled, true);
  assert.equal(clears, 1);
  assert.equal((await api.POST(request({ ...base, kind: "COUNTRY", value: "tr" }))).status, 200);
  assert.equal(commands[1].updates[0].u.$set.value, "TR");
  const body = { id: "a".repeat(64), updatedAt: "2026-10-31T00:00:00.000Z" };
  assert.equal((await api.DELETE(request(body))).status, 409);
  matched = 1;
  assert.equal((await api.DELETE(request(body))).status, 200);
  assert.equal(commands.at(-1)!.updates[0].u.$set.enabled, false);
  assert.equal(commands.at(-1)!.updates[0].q.updatedAt.$date, body.updatedAt);
});

test("the security page carries the access rules and no gateway overrides", () => {
  const page = fs.readFileSync("app/(dashboard)/dashboard/security/page.tsx", "utf8");
  assert.match(page, /<EmergencySwitch \/>/);
  assert.match(page, /<SiteSecurityManager \/>/);
  assert.doesNotMatch(page, /DonorGatewayOverrides/);
  assert.equal(fs.existsSync("app/api/admin/donor-gateway-override"), false);
  for (const f of ["app/(dashboard)/dashboard/security/SiteSecurityManager.tsx", "lib/site-security/request.ts", "app/api/admin/site-security/route.ts"])
    assert.doesNotMatch(fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ""), /Minber|منبر|minbaralaksa/i, f);
});

test("rules store: a slow first read gives up quickly (caller fails open); expired rules answer at once while refreshing", async () => {
  let release: (v: Row) => void = () => {};
  let reads = 0;
  const prisma = {
    $runCommandRaw: () => { reads++; return new Promise<Row>((resolve) => { release = resolve; }); },
  };
  const store = load("lib/site-security/store.ts", {
    "server-only": {},
    "node:crypto": { createHash },
    "@/lib/prisma": { prisma },
  });
  const started = Date.now();
  await assert.rejects(store.accessRules());
  assert.ok(Date.now() - started < store.RULES_WAIT_MS + 300);
  // The slow read finishes later and fills the cache with "no rules".
  release({ ok: 1, cursor: { firstBatch: [{ rules: [] }] } });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(await store.accessRules(), []);
  assert.equal(reads, 1);
});
