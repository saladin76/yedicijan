// Port 3 (ops/users): Minber al-Aqsa's users area, adapted to Yedicihan.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { sanitizeImportRow, importOrderId, IMPORT_RUN_ID_RE } from "../../lib/donations/bulk-import";
import { donorProfileSchema } from "../../lib/dashboard/donor-profile";

const read = (p: string) => fs.readFileSync(p, "utf8");

test("donor profile editing: admin only, optimistic lock, never touches donations, keeps consent", () => {
  const route = read("app/api/dashboard/donors/[id]/profile/route.ts");
  assert.match(route, /requireAdminSession\(session\)/);
  assert.match(route, /updatedAt: new Date\(updatedAt\)/);
  assert.match(route, /PROFILE_CONFLICT/);
  assert.match(route, /VERIFY_EMAIL_IN_LINKED_IDENTITIES/);
  assert.doesNotMatch(route, /donation\.(update|delete|create)/);
  assert.doesNotMatch(route, /whatsappOptIn|emailOptIn|doNotContact/, "contact edits never change consent");
  assert.equal(donorProfileSchema.safeParse({ name: "A", updatedAt: new Date().toISOString(), extra: 1 }).success, false, "strict schema");
  assert.equal(donorProfileSchema.safeParse({ name: "A", preferredLang: "tr", updatedAt: new Date().toISOString() }).success, true);
});

test("donor donations table: read only, one-time donations, no recurring plans", () => {
  const route = read("app/api/users/[id]/donations/route.ts");
  assert.doesNotMatch(route, /export async function (POST|PUT|PATCH|DELETE)/);
  assert.doesNotMatch(route, /subscription(Id)?: true|prisma\.subscription/);
  const table = read("components/dashboard/UserDonationsTable.tsx");
  assert.doesNotMatch(table, /subscri|recurring|PAYPAL|شهري/i);
  assert.match(read("components/dashboard/ViewUserProfileDialog.tsx"), /<UserDonationsTable userId=\{user\.id\}/);
});

test("smart WhatsApp from the donor profile keeps Yedicihan's opt-in rule for marketing", () => {
  const dialog = read("components/dashboard/SmartWhatsappDialog.tsx");
  assert.match(dialog, /WHATSAPP_OPT_IN_REQUIRED/);
  const service = read("lib/communication/smart-whatsapp-service.ts");
  assert.match(service, /marketing && profile\.whatsappOptIn !== true \? "WHATSAPP_OPT_IN_REQUIRED"/);
  const send = read("components/dashboard/SendTemplateDialog.tsx");
  assert.match(send, /props\.target\.kind === "user"\) return <SmartWhatsappDialog/);
});

test("team permission picker offers no monthly-donations key", () => {
  const picker = read("components/dashboard/TeamPermissionPicker.tsx");
  assert.doesNotMatch(picker, /"monthly"/);
  assert.match(read("app/(dashboard)/dashboard/users/_components/UsersManagement.tsx"), /<TeamPermissionPicker value=\{editPermissions\}/);
});

test("closing a member from the list uses the #34 DELETE (account closed, records kept)", () => {
  const ui = read("app/(dashboard)/dashboard/users/_components/UsersManagement.tsx");
  assert.match(ui, /axios\.delete\(`\/api\/users\/\$\{memberToDelete\.id\}`\)/);
  assert.match(ui, /updatedAt: selectedUser\.updatedAt/);
});

test("bulk import: server re-validates every browser-parsed row; runs are retry safe", () => {
  assert.ok(IMPORT_RUN_ID_RE.test("abcd1234efgh"));
  assert.equal(importOrderId("run12345", "K1#2"), "BULK:run12345:K1#2");
  assert.equal(sanitizeImportRow({ email: "not-an-email", amount: 5, dedupKey: "k" }), null);
  assert.equal(sanitizeImportRow({ email: "a@b.co", amount: 0, dedupKey: "k" }), null);
  const row = sanitizeImportRow({ email: " A@B.CO ", amount: 10, dedupKey: "k#1", currency: "XXX", status: "WEIRD", locale: "zz" });
  assert.ok(row);
  assert.equal(row!.email, "a@b.co");
  assert.equal(row!.currency, "USD");
  assert.equal(row!.status, "FAILED");
  assert.equal(row!.locale, "ar");
  const commit = read("app/api/admin/donations/bulk-import/commit/route.ts");
  assert.doesNotMatch(commit, /^import .*(events\/dispatch|conversion|telegram|communication)/im, "historical records send nothing");
});
