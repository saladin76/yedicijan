// Ported from Minber al-Aqsa and adapted to Yedicihan: Albaraka and PayFor only (no PayPal), so the
// PayPal checkout-inspection cases are not brought. The read-only gateway GET is tested for
// authorization, validation, read-only access and card masking.
import * as cardTrace from "../../lib/donations/card-last-four";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { gatewayDisplayAmounts } from "../../lib/donations/gateway-diagnostics";
import { donationPaymentEvidence } from "../../lib/donations/payment-evidence";

const id = "507f1f77bcf86cd799439011";
const donation = {
  id, provider: "ALBARAKA", paymentMethod: "CARD", providerOrderId: "ORDERFIXTURE001",
  status: "FAILED", paidAt: null as Date | null, currency: "TRY", amount: 100, totalAmount: 100,
  amountUSD: 3, createdAt: new Date("2026-10-26T01:00:00Z"), billingReason: null,
  providerRaw: { albarakaRequest: { amount: "10000", currencyCode: "TL" } } as Record<string, unknown>,
  providerTxnType: "Sale", providerTxnResult: "Failed", providerProcReturnCode: "05", providerErrorMessage: null,
  providerAuthCode: null, providerHostRefNum: null, cardDetails: null as null | { cardNumber: string },
};

test("bank request currency conversion remains an attempted amount and never becomes confirmed money", () => {
  const failed = gatewayDisplayAmounts({ provider: "ALBARAKA", providerRaw: { albarakaRequest: { amount: "1493109", currencyCode: "TL" } } });
  assert.equal(failed.requestedGatewayAmount, 14931.09); assert.equal(failed.requestedGatewayCurrency, "TRY");
  const unknownCode = gatewayDisplayAmounts({ provider: "ALBARAKA", providerRaw: { albarakaRequest: { amount: "100", currencyCode: "XX" } } });
  assert.equal(unknownCode.requestedGatewayAmount, null);
  const payfor = gatewayDisplayAmounts({ provider: "PAYFOR", providerRaw: {} });
  assert.equal(payfor.requestedGatewayAmount, null);
});

function routeHarness({ session = { user: { role: "ADMIN" } } as unknown, allowed = true, row = donation as typeof donation | null } = {}) {
  const reads: string[] = [];
  const dependencies: Record<string, unknown> = {
    "@/lib/donations/card-last-four": cardTrace,
    "next/server": { NextResponse: { json: (body: unknown, options?: { status?: number; headers?: Record<string, string> }) => ({ body, status: options?.status ?? 200, headers: options?.headers }) } },
    "next-auth": { getServerSession: async () => session },
    "@/app/api/auth/[...nextauth]/options": { authOptions: {} },
    "@/lib/dashboard/permissions": { sessionHasDashboardPermission: () => allowed },
    "@/lib/donations/gateway-raw": { flattenGatewayRaw: () => ({ entries: [], truncated: false }) },
    "@/lib/donations/gateway-diagnostics": { gatewayDisplayAmounts },
    "@/lib/donations/payment-evidence": { donationPaymentEvidence },
    "@/lib/prisma": { prisma: { donation: new Proxy({ findUnique: async () => { reads.push("donation-get"); return row; } }, { get(target, key) { assert.equal(key, "findUnique", "Gateway inspection attempted a database mutation"); return target.findUnique; } }) } },
  };
  type Reply = { status: number; headers?: Record<string, string>; body: { refs: { cardLast4: string | null }; paidAmount: number | null; requestedGatewayAmount: number | null } };
  const loaded = { exports: {} as { GET(request: unknown, context: { params: Promise<{ id: string }> }): Promise<Reply> } };
  const code = ts.transpileModule(readFileSync("app/api/admin/donations/[id]/gateway/route.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new vm.Script(code).runInNewContext({ exports: loaded.exports, module: loaded, console, Date, require: (name: string) => { assert.ok(name in dependencies, `Unexpected dependency ${name}`); return dependencies[name]; } });
  return { reads, get: (reference = id) => loaded.exports.GET({}, { params: Promise.resolve({ id: reference }) }) };
}

test("authorized gateway GET only reads the donation and never reports unconfirmed money", async () => {
  const h = routeHarness(); const reply = await h.get();
  assert.equal(reply.status, 200); assert.deepEqual(h.reads, ["donation-get"]);
  assert.equal(reply.body.paidAmount, null); assert.equal(reply.body.requestedGatewayAmount, 100);
  assert.equal(reply.headers?.["Cache-Control"], "private, no-store");
});

test("gateway permissions and reference validation prevent every database read before authorization", async () => {
  for (const [options, expected] of [[{ session: null }, 401], [{ allowed: false }, 403]] as const) {
    const h = routeHarness(options); assert.equal((await h.get()).status, expected); assert.equal(h.reads.length, 0);
  }
  const invalid = routeHarness(); assert.equal((await invalid.get("invalid")).status, 404); assert.equal(invalid.reads.length, 0);
  const missing = routeHarness({ row: null }); assert.equal((await missing.get()).status, 404); assert.deepEqual(missing.reads, ["donation-get"]);
});

test("authorized donation inspection exposes last four digits without the underlying card number", async () => {
  const reply = await routeHarness({ row: { ...donation, providerRaw: { cardSummary: { last4: "4242" } }, cardDetails: { cardNumber: "4242424242424242" } } }).get();
  assert.equal(reply.body.refs.cardLast4, "4242"); assert.doesNotMatch(JSON.stringify(reply.body), /4242424242424242/);
});

test("the gateway route never imports a gateway client or a write path", () => {
  const route = readFileSync("app/api/admin/donations/[id]/gateway/route.ts", "utf8");
  assert.doesNotMatch(route, /from ["']@\/lib\/(albaraka|payfor|payment-gateway|paypal)["']/);
  assert.doesNotMatch(route, /\.(update|create|delete|upsert)(Many)?\(/);
});
