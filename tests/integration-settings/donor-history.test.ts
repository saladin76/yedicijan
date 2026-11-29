// Ported from Minber al-Aqsa. Its third case (Minber's own Administration sidebar, incl. the AI concierge) is not ported.
import assert from "node:assert/strict";
import test from "node:test";
import { historyBefore, historyPage, parseHistoryCursor } from "../../lib/communication/donor-history";
import { pathToDashboardPermission } from "../../lib/dashboard/permissions";
const ids = ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012", "507f1f77bcf86cd799439013"];

test("history cursor preserves same-time rows across channel archives", () => {
  const createdAt = new Date("2026-10-25T01:00:00Z");
  const rows = [ {id: ids[0], source: "delivery" as const, createdAt}, {id: ids[1], source: "legacy" as const, createdAt}, {id: ids[2], source: "legacy" as const, createdAt} ];
  const first = historyPage(rows, 1); assert.equal(first.items[0].id, ids[2]);
  const cursor = parseHistoryCursor(first.next); assert.equal(cursor?.id, ids[2]);
  const legacy = historyBefore(cursor, "legacy"); assert.equal(legacy.OR?.length, 2);
  const delivery = historyBefore(cursor, "delivery"); assert.equal(delivery.OR?.length, 2);
  assert.throws(() => parseHistoryCursor("garbage"));
});

test("donor history is a communication permission, independent from donor administration", () => {
  assert.equal(pathToDashboardPermission(`/dashboard/users/donors/${ids[0]}/communication`), "messages");
  assert.equal(pathToDashboardPermission("/dashboard/users/donors"), "donors");
});
