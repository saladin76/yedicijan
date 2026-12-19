// PENDING donations: settlement route guard and every reader of "unsettled" rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import ts from "typescript";
import { donationChartStatusWhere } from "../lib/dashboard/donation-chart-filter-scope";

const read = (p: string) => readFileSync(join(__dirname, "..", p), "utf8");

const LEGACY_UNPAID = [{ paidAt: null }, { paidAt: { isSet: false } }];

// donation-usd-revenue.ts imports prisma, so load it the way the existing dashboard test does.
function loadUsdRevenue(): { donationStatusWhere: (status: string) => unknown } {
  const compiled = ts.transpileModule(read("lib/dashboard/donation-usd-revenue.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const output = { exports: {} as { donationStatusWhere: (status: string) => unknown } };
  new vm.Script(compiled).runInNewContext({
    module: output,
    exports: output.exports,
    require: (name: string) => {
      if (name === "@/lib/prisma") return { prisma: {} };
      if (name === "@prisma/client") return {};
      throw new Error("Unexpected dependency: " + name);
    },
  });
  return output.exports;
}

// vm-created objects come from another realm, so compare plain JSON copies.
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));

test("dashboard PENDING filter matches PENDING rows and legacy PAID rows without paidAt", () => {
  const { donationStatusWhere } = loadUsdRevenue();
  assert.deepEqual(plain(donationStatusWhere("PENDING")), {
    OR: [{ status: "PENDING" }, { status: "PAID", OR: LEGACY_UNPAID }],
  });
});

test("dashboard PAID and FAILED filters are unchanged", () => {
  const { donationStatusWhere } = loadUsdRevenue();
  assert.deepEqual(plain(donationStatusWhere("PAID")), { status: "PAID", paidAt: { not: null } });
  assert.deepEqual(plain(donationStatusWhere("FAILED")), { status: "FAILED" });
});

test("chart PENDING scope matches PENDING and legacy unpaid rows within the date range", () => {
  const start = new Date("2026-12-01T00:00:00Z");
  const end = new Date("2026-12-31T23:59:59Z");
  assert.deepEqual(donationChartStatusWhere("PENDING", start, end), {
    createdAt: { gte: start, lte: end },
    OR: [{ status: "PENDING" }, { status: "PAID", OR: LEGACY_UNPAID }],
  });
});

test("chart all-scope pulls PENDING rows in alongside PAID and FAILED", () => {
  const start = new Date("2026-12-01T00:00:00Z");
  const end = new Date("2026-12-31T23:59:59Z");
  const where = JSON.stringify(donationChartStatusWhere("all", start, end));
  assert.match(where, /"status":"PENDING"/);
});

test("Telegram pending listing and count use PENDING with the legacy arm", () => {
  const commands = read("lib/telegram/commands.ts");
  assert.match(commands, /OR: \[\{ status: "PENDING" \}, \{ status: "PAID", OR: \[\{ paidAt: null \}, \{ paidAt: \{ isSet: false \} \}\] \}\]/);
  assert.match(commands, /const PENDING_PAID: Prisma\.DonationWhereInput = \{\n\s+OR: \[\{ status: "PENDING" \}/);
  assert.doesNotMatch(commands, /\{ status: "PAID", paidAt: null \}/);
});

test("Telegram status badge labels PENDING as awaiting confirmation", () => {
  const format = read("lib/telegram/format.ts");
  assert.match(format, /if \(d\.status === "PENDING"\) return \{ emoji: "⏳", label: "قيد التأكيد" \};/);
});

test("reconcile selects PENDING and legacy PAID rows, and still never touches paid rows", () => {
  const reconcile = read("lib/donations/reconcile-unconfirmed.ts");
  assert.match(reconcile, /\{ status: "PENDING" \},\n\s+\{ status: "PAID", OR: \[\{ paidAt: null \}, \{ paidAt: \{ isSet: false \} \}\] \}/);
  assert.match(reconcile, /where: \{ id: donation\.id, OR: \[\{ paidAt: null \}, \{ paidAt: \{ isSet: false \} \}\] \}/);
});

test("settlement refuses a FAILED row and only settles PENDING or legacy unpaid rows", () => {
  const route = read("app/api/payfor/3dpay/ok/route.ts");
  const guard = route.indexOf('if (donation.status === "FAILED") return { ok: false as const, reason: "already_failed" as const };');
  const settle = route.indexOf("const settled = await tx.donation.updateMany({");
  assert.ok(guard > 0, "FAILED guard exists");
  assert.ok(guard < settle, "FAILED guard runs before the settle update");
  assert.ok(route.indexOf("if (donation.paidAt !== null) return { ok: true as const };") < guard, "settled rows short-circuit first");
  assert.match(route.slice(settle, settle + 400), /where: \{ id: donation\.id, paidAt: null \},\n\s+data: \{\n\s+status: "PAID",\n\s+paidAt: new Date\(\)/);
});

test("the dialog and status pill type PENDING", () => {
  assert.match(read("components/dashboard/donations/EditDonationDialog.tsx"), /status: "PAID" \| "FAILED" \| "PENDING";/);
  assert.match(read("components/dashboard/DonationFinancialStatus.tsx"), /export type DonationFinancialStatusValue = "PENDING" \| "PAID" \| "FAILED";/);
});
