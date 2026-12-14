// Archive-write failure after a provider send: the delivery must be recorded as outcome-uncertain for
// reconciliation, never thrown back up (which would stop the cursor) and never resent.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { prisma } from "../lib/prisma";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://stub:stub@localhost:1/stub";

// `server-only` is a Next.js build guard that is not installed in this checkout.
const SERVER_ONLY_STUB = "/__messaging-test__/server-only.js";
require.cache[SERVER_ONLY_STUB] = { id: SERVER_ONLY_STUB, filename: SERVER_ONLY_STUB, loaded: true, exports: {} } as unknown as NodeJS.Module;
const M = Module as unknown as { _resolveFilename: (req: string, ...rest: unknown[]) => string };
const resolveFilename = M._resolveFilename;
M._resolveFilename = function (req, ...rest) {
  return req === "server-only" ? SERVER_ONLY_STUB : resolveFilename.call(this, req, ...rest);
};

type AnyFn = (...args: unknown[]) => unknown;
const db = prisma as unknown as Record<string, Record<string, AnyFn>>;
const patched: Array<[string, string, AnyFn]> = [];
function patch(model: string, method: string, fn: AnyFn) {
  patched.push([model, method, db[model][method]]);
  db[model][method] = fn;
}
afterEach(() => {
  for (const [model, method, original] of patched.splice(0)) db[model][method] = original;
});

let recordUncertain: typeof import("../lib/communication/retry-recipient-guard").recordUncertainAfterDispatch;
let statusWrites: Array<{ where: unknown; data: Record<string, unknown> }>;
let eventWrites: Array<{ data: Record<string, unknown> }>;
beforeEach(async () => {
  statusWrites = [];
  eventWrites = [];
  ({ recordUncertainAfterDispatch: recordUncertain } = await import("../lib/communication/retry-recipient-guard"));
});

test("a failed status write keeps the provider id and marks the delivery uncertain (no throw)", async () => {
  patch("communicationDelivery", "update", async (args: unknown) => {
    statusWrites.push(args as never);
    return {};
  });
  await recordUncertain("67b000000000000000000001", "WHATSAPP", "META_WHATSAPP", "wamid.123", "PROVIDER_ACCEPTED_ARCHIVE_WRITE_FAILED");
  assert.equal(statusWrites.length, 1);
  const data = statusWrites[0].data;
  assert.equal(data.status, "FAILED");
  assert.equal(data.providerMessageId, "wamid.123");
  assert.equal(data.errorMessage, "DELIVERY_OUTCOME_UNCERTAIN  PROVIDER_ACCEPTED_ARCHIVE_WRITE_FAILED");
});

test("when the status write also fails, a provider-event reconciliation row is written instead", async () => {
  patch("communicationDelivery", "update", async () => { throw new Error("db down"); });
  patch("communicationProviderEvent", "create", async (args: unknown) => {
    eventWrites.push(args as never);
    return {};
  });
  await recordUncertain("67b000000000000000000002", "WHATSAPP", "META_WHATSAPP", "wamid.456", "PROVIDER_ACCEPTED_ARCHIVE_WRITE_FAILED");
  assert.equal(eventWrites.length, 1);
  const data = eventWrites[0].data;
  assert.equal(data.providerMessageId, "wamid.456");
  assert.equal(data.eventType, "SEND_OUTCOME_UNRECORDED");
  assert.equal(data.idempotencyKey, "reconcile:67b000000000000000000002");
});

test("even when every write fails it resolves, so the batch cursor still advances", async () => {
  patch("communicationDelivery", "update", async () => { throw new Error("db down"); });
  patch("communicationProviderEvent", "create", async () => { throw new Error("db down"); });
  await assert.doesNotReject(recordUncertain("67b000000000000000000003", "EMAIL", "ELASTIC_EMAIL", null));
});
