// CSV escaping for dashboard exports: RFC 4180 quoting and spreadsheet formula-injection prefixes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, csvLine } from "../lib/dashboard/csv-cell";
import { buildDonationExport, type DonationExportRow } from "../lib/dashboard/donation-export";

test("csvCell quotes every field and doubles embedded quotes", () => {
  assert.equal(csvCell("plain"), '"plain"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("a,b\nc"), '"a,b\nc"');
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(undefined), '""');
});

test("csvCell neutralises formula triggers with a leading apostrophe", () => {
  for (const v of ['=HYPERLINK("http://x","y")', "+1+1", "-2+3", "@SUM(A1)", "\tcmd", "\rcmd"]) {
    const cell = csvCell(v);
    assert.ok(cell.startsWith("\"'"), `expected apostrophe prefix for ${JSON.stringify(v)}, got ${cell}`);
  }
});

test("csvCell leaves ordinary text and real numbers alone", () => {
  assert.equal(csvCell("أحمد علي"), '"أحمد علي"');
  assert.equal(csvCell("O'Brien"), '"O\'Brien"');
  assert.equal(csvCell(-5), '"-5"');
  assert.equal(csvCell(12.5), '"12.5"');
  assert.equal(csvCell(new Date("2026-01-02T03:04:05.000Z")), '"2026-01-02T03:04:05.000Z"');
});

test("csvLine joins encoded cells with commas", () => {
  assert.equal(csvLine(["a", 1, "=x"]), '"a","1","\'=x"');
});

function row(overrides: Partial<DonationExportRow>): DonationExportRow {
  return {
    id: "64b000000000000000000001",
    status: "PAID",
    createdAt: new Date("2026-01-02T03:04:05.000Z"),
    paidAt: new Date("2026-01-02T03:05:00.000Z"),
    donor: { id: "u1", name: "Donor", email: "d@example.com", phone: null, countryCode: null },
    donorCountryCode: null,
    locale: "ar",
    currency: "USD",
    amount: 10,
    amountUSD: 10,
    teamSupport: 0,
    fees: 0,
    totalAmount: 10,
    coverFees: false,
    campaigns: [{ id: "c1", title: "Project" }],
    categories: [],
    referral: null,
    paymentMethod: "CARD",
    provider: null,
    providerOrderId: null,
    providerErrorMessage: null,
    comment: null,
    attribution: null,
    ...overrides,
  };
}

test("donation CSV export neutralises an attacker-controlled donor name and campaign title", async () => {
  const out = await buildDonationExport({
    format: "csv",
    title: "تقرير التبرعات",
    filters: [],
    donations: [
      row({
        donor: { id: "u2", name: '=HYPERLINK("https://evil.example","click")', email: "e@example.com", phone: null, countryCode: null },
      }),
      row({ id: "64b000000000000000000002", campaigns: [{ id: "c2", title: "+cmd|' /C calc'!A0" }] }),
    ],
  });
  const text = out.body.toString("utf8").replace(/^﻿/, "");
  // The raw formula must never start a cell: every occurrence is preceded by a quote and apostrophe.
  assert.ok(text.includes(`"'=HYPERLINK(""https://evil.example"",""click"")"`), text);
  assert.ok(text.includes(`"'+cmd|' /C calc'!A0"`), text);
  assert.doesNotMatch(text, /(^|,)"=HYPERLINK/m);
  assert.doesNotMatch(text, /(^|,)"\+cmd/m);
});

test("donation CSV export quotes a value containing a comma so the row keeps its columns", async () => {
  const out = await buildDonationExport({
    format: "csv",
    title: "t",
    filters: [],
    donations: [row({ donor: { id: "u3", name: "Doe, Jane", email: null, phone: null, countryCode: null } })],
  });
  const text = out.body.toString("utf8");
  assert.ok(text.includes('"Doe, Jane"'), text);
});
