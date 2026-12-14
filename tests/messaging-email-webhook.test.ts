// Email webhook decisions: DB failures must throw (so the provider retries), duplicates must stay idempotent,
// and an unsubscribe whose consent write fails must not be recorded as processed.
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import { prisma } from "../lib/prisma";
import type { NormalizedEmailEvent } from "../lib/communication/providers/elastic-email/webhook-events";

process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://stub:stub@localhost:1/stub";

// `server-only` is a Next.js build guard and is not installed in this checkout. Resolve it to an inert module
// so the server-side service can load under plain node:test.
const SERVER_ONLY_STUB = "/__messaging-test__/server-only.js";
require.cache[SERVER_ONLY_STUB] = { id: SERVER_ONLY_STUB, filename: SERVER_ONLY_STUB, loaded: true, exports: {} } as unknown as NodeJS.Module;
const resolveFilename = (Module as unknown as { _resolveFilename: (req: string, ...rest: unknown[]) => string })._resolveFilename;
(Module as unknown as { _resolveFilename: (req: string, ...rest: unknown[]) => string })._resolveFilename = function (req, ...rest) {
  return req === "server-only" ? SERVER_ONLY_STUB : resolveFilename.call(this, req, ...rest);
};

type AnyFn = (...args: unknown[]) => unknown;
const db = prisma as unknown as Record<string, Record<string, AnyFn>>;
const patched: Array<[string, string, AnyFn]> = [];
function patch(model: string, method: string, fn: AnyFn) {
  const delegate = db[model];
  patched.push([model, method, delegate[method]]);
  delegate[method] = fn;
}

let processEvents: typeof import("../lib/communication/email-webhook-service").processElasticEmailEvents;
let createCalls: unknown[];
let updateCalls: unknown[];

beforeEach(async () => {
  createCalls = [];
  updateCalls = [];
  ({ processElasticEmailEvents: processEvents } = await import("../lib/communication/email-webhook-service"));
});

afterEach(() => {
  for (const [model, method, original] of patched.splice(0)) db[model][method] = original;
});

const baseEvent = (over: Partial<NormalizedEmailEvent> = {}): NormalizedEmailEvent => ({
  providerMessageId: "msg-1",
  eventType: "delivered",
  status: "DELIVERED",
  recipient: null,
  errorMessage: null,
  occurredAt: "2026-12-01T00:00:00Z",
  idempotencyKey: "elastic:msg-1:delivered:2026-12-01T00:00:00Z",
  suppression: "none",
  ...over,
});

const dbDown = async () => { throw new Error("connection refused"); };
const noEvent = () => null;
const deliveryRow = { id: "del-1", status: "SENT", campaignId: null };

test("a stored duplicate is skipped without touching the delivery", async () => {
  patch("communicationProviderEvent", "findFirst", async () => ({ id: "ev-1" }));
  patch("communicationDelivery", "findFirst", async () => { throw new Error("should not look up"); });
  const summary = await processEvents([baseEvent()]);
  assert.equal(summary.duplicates, 1);
  assert.equal(summary.processed, 0);
});

test("a DB error while checking for a duplicate throws, it is not read as 'new'", async () => {
  patch("communicationProviderEvent", "findFirst", dbDown);
  await assert.rejects(processEvents([baseEvent()]), /connection refused/);
});

test("a DB error on the delivery lookup throws and records nothing", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", dbDown);
  patch("communicationProviderEvent", "create", async (args: unknown) => { createCalls.push(args); return {}; });
  await assert.rejects(processEvents([baseEvent()]), /connection refused/);
  assert.equal(createCalls.length, 0);
});

test("a failed delivery status write throws before the event is marked processed", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", async () => deliveryRow);
  patch("communicationDelivery", "update", dbDown);
  patch("communicationProviderEvent", "create", async (args: unknown) => { createCalls.push(args); return {}; });
  await assert.rejects(processEvents([baseEvent()]));
  assert.equal(createCalls.length, 0, "event must not be stored, so the retry re-applies the status");
});

test("a failed event write throws (non-2xx) rather than being swallowed", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", async () => deliveryRow);
  patch("communicationDelivery", "update", async (args: unknown) => { updateCalls.push(args); return {}; });
  patch("communicationProviderEvent", "create", dbDown);
  await assert.rejects(processEvents([baseEvent()]), /connection refused/);
});

test("a unique-key race on insert is a duplicate, not an error", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", async () => deliveryRow);
  patch("communicationDelivery", "update", async () => ({}));
  patch("communicationProviderEvent", "create", async () => { throw Object.assign(new Error("dup"), { code: "P2002" }); });
  const summary = await processEvents([baseEvent()]);
  assert.equal(summary.duplicates, 1);
  assert.equal(summary.processed, 0);
});

test("happy path: status advances and the event is stored once", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", async () => deliveryRow);
  patch("communicationDelivery", "update", async (args: unknown) => { updateCalls.push(args); return {}; });
  patch("communicationProviderEvent", "create", async (args: unknown) => { createCalls.push(args); return {}; });
  const summary = await processEvents([baseEvent()]);
  assert.equal(summary.processed, 1);
  assert.equal(summary.deliveryUpdates, 1);
  assert.equal(summary.unmatched, 0);
  assert.equal(updateCalls.length, 1);
  assert.equal(createCalls.length, 1);
});

test("an event with no matching delivery is stored as unmatched, not an error", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", async () => null);
  patch("communicationProviderEvent", "create", async (args: unknown) => { createCalls.push(args); return {}; });
  const summary = await processEvents([baseEvent()]);
  assert.equal(summary.unmatched, 1);
  assert.equal(summary.processed, 1);
});

test("an unsubscribe whose consent write fails throws and is not recorded as processed", async () => {
  patch("communicationProviderEvent", "findFirst", noEvent);
  patch("communicationDelivery", "findFirst", async () => null);
  // suppressEmailRecipient swallows its own errors and reports applied=false; the service must turn that into a throw.
  patch("user", "findFirst", dbDown);
  patch("communicationProviderEvent", "create", async (args: unknown) => { createCalls.push(args); return {}; });
  await assert.rejects(
    processEvents([baseEvent({ eventType: "unsubscribed", status: "UNSUBSCRIBED", recipient: "donor@example.org", suppression: "unsubscribe", idempotencyKey: "elastic:msg-1:unsub" })]),
    /EMAIL_SUPPRESSION_NOT_APPLIED/,
  );
  assert.equal(createCalls.length, 0);
});

test("with no database configured the batch is a no-op", async () => {
  const saved = process.env.DATABASE_URL;
  Reflect.deleteProperty(process.env, "DATABASE_URL");
  try {
    const summary = await processEvents([baseEvent()]);
    assert.equal(summary.processed, 0);
    assert.equal(summary.received, 1);
  } finally {
    process.env.DATABASE_URL = saved;
  }
});
