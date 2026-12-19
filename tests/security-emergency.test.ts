// Emergency switch: in SITE mode the public pages close, while the dashboard, sign-in, admin APIs,
// cron, webhooks, bank callbacks and success pages stay open. Payment starts keep their own refusal.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import * as policy from "../lib/site-security/emergency-policy";
import * as texts from "../lib/site-security/emergency-texts";

class FakeResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
  constructor(body: string, init: { status?: number; headers?: Record<string, string> } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.headers = init.headers ?? {};
  }
  static json(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}) {
    return new FakeResponse(JSON.stringify(body), { ...init, headers: { ...init.headers, "Content-Type": "application/json" } });
  }
}

let storedMode = "OFF";
const prisma = {
  $runCommandRaw: async () => ({ cursor: { firstBatch: storedMode === "OFF" ? [] : [{ _id: "site", mode: storedMode }] } }),
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
function load(file: string, dependencies: Row): Row {
  const loaded = { exports: {} as Row };
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new vm.Script(source).runInNewContext({
    module: loaded,
    exports: loaded.exports,
    Promise, Error, JSON, Object, Array, Number, String, Date, RegExp, Math, Set, Map,
    setTimeout, clearTimeout,
    console: { error() {}, warn() {}, log() {} },
    process: { env: {} },
    require: (id: string) => {
      if (id in dependencies) return dependencies[id];
      throw new Error(`unexpected import in fixture: ${id}`);
    },
  });
  return loaded.exports;
}

const emergency = load(`${process.cwd()}/lib/site-security/emergency.ts`, {
  "server-only": {},
  "next/server": { NextResponse: FakeResponse, NextRequest: class {} },
  "@/lib/prisma": { prisma },
  "./emergency-policy": policy,
  "./emergency-texts": texts,
});

const req = (pathname: string, method = "GET") => ({
  nextUrl: { pathname },
  method,
  cookies: { get: () => undefined },
  headers: { get: () => null },
});

async function withMode(mode: string, run: () => Promise<void>) {
  storedMode = mode;
  emergency.clearEmergencyCache();
  try { await run(); } finally { storedMode = "OFF"; emergency.clearEmergencyCache(); }
}

test("pure decision: SITE closes public pages only", () => {
  for (const p of ["/", "/ar", "/tr/campaign/abc", "/en/donate", "/ar/about"])
    assert.equal(emergency.pageClosureApplies(p, "SITE"), true, p);
  for (const p of ["/ar/dashboard", "/dashboard/security", "/ar/auth/signin", "/api/auth/session", "/api/admin/site-security/emergency",
    "/api/cron/communication-run-due", "/api/albaraka/3d/callback", "/api/payfor/3dpay/ok", "/ar/success/6af674e2d1cd34cbb9de7d1a", "/api/donations"])
    assert.equal(emergency.pageClosureApplies(p, "SITE"), false, p);
  for (const mode of ["OFF", "DONATIONS"]) assert.equal(emergency.pageClosureApplies("/ar/campaign", mode), false, mode);
});

test("middleware response: a public page gets the 503 maintenance page in SITE mode", async () => {
  await withMode("SITE", async () => {
    const res = await emergency.emergencyPageResponse(req("/ar/campaign/water-well"));
    assert.ok(res, "closed");
    assert.equal(res.status, 503);
    assert.equal(res.body, policy.EMERGENCY_PAGE);
    assert.equal(res.headers["Cache-Control"], "no-store");
  });
});

test("middleware response: admins, sign-in, callbacks and APIs are never blocked by the page closure", async () => {
  await withMode("SITE", async () => {
    for (const p of ["/ar/dashboard", "/dashboard/security", "/ar/auth/signin", "/api/admin/site-security/emergency", "/api/albaraka/3d/callback"])
      assert.equal(await emergency.emergencyPageResponse(req(p)), null, p);
  });
});

test("middleware response: nothing is closed in OFF or DONATIONS mode", async () => {
  for (const mode of ["OFF", "DONATIONS"]) {
    await withMode(mode, async () => {
      assert.equal(await emergency.emergencyPageResponse(req("/ar/campaign")), null, mode);
    });
  }
});

test("payment starts still refuse in SITE mode through the existing route check", async () => {
  await withMode("SITE", async () => {
    const res = await emergency.emergencyResponse(req("/api/donations", "POST"));
    assert.ok(res);
    assert.equal(res.status, 503);
    assert.match(res.body, /DONATIONS_PAUSED/);
  });
});

test("a failed state read keeps the site open (never closes by accident)", async () => {
  const failing = load(`${process.cwd()}/lib/site-security/emergency.ts`, {
    "server-only": {},
    "next/server": { NextResponse: FakeResponse, NextRequest: class {} },
    "@/lib/prisma": { prisma: { $runCommandRaw: async () => { throw new Error("down"); } } },
    "./emergency-policy": policy,
    "./emergency-texts": texts,
  });
  failing.clearEmergencyCache();
  assert.equal(await failing.emergencyPageResponse(req("/ar/campaign")), null);
});
