import test, { before } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";

type Store = typeof import("../lib/communication/email-suppression-store");
let store: Store;

before(async () => {
  // The store is a server-only module. The `server-only` package is not installed in this repo,
  // so this test process resolves that bare specifier to an empty module. Scoped to this file.
  const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown };
  const originalLoad = loader._load;
  loader._load = function (request: string, ...rest: unknown[]) {
    if (request === "server-only") return {};
    return originalLoad.call(this, request, ...rest);
  };
  store = await import("../lib/communication/email-suppression-store");
});

test("scope is MARKETING for unsubscribe and ALL for bounce and complaint", () => {
  assert.equal(store.scopeForSuppressionReason("UNSUBSCRIBE"), "MARKETING");
  assert.equal(store.scopeForSuppressionReason("HARD_BOUNCE"), "ALL");
  assert.equal(store.scopeForSuppressionReason("COMPLAINT"), "ALL");
});

test("a later UNSUBSCRIBE never downgrades a COMPLAINT or BOUNCE ALL suppression to MARKETING", () => {
  assert.equal(store.escalateEmailSuppression({ reason: "COMPLAINT", scope: "ALL" }, "UNSUBSCRIBE"), null);
  assert.equal(store.escalateEmailSuppression({ reason: "HARD_BOUNCE", scope: "ALL" }, "UNSUBSCRIBE"), null);
  assert.equal(store.escalateEmailSuppression({ reason: "COMPLAINT", scope: "ALL" }, "HARD_BOUNCE"), null);
});

test("a complaint or bounce arriving after an unsubscribe escalates the row to ALL", () => {
  assert.deepEqual(store.escalateEmailSuppression({ reason: "UNSUBSCRIBE", scope: "MARKETING" }, "COMPLAINT"), { reason: "COMPLAINT", scope: "ALL" });
  assert.deepEqual(store.escalateEmailSuppression({ reason: "UNSUBSCRIBE", scope: "MARKETING" }, "HARD_BOUNCE"), { reason: "HARD_BOUNCE", scope: "ALL" });
});

test("a bounce arriving after a complaint keeps the complaint, the more severe reason", () => {
  assert.equal(store.escalateEmailSuppression({ reason: "COMPLAINT", scope: "ALL" }, "HARD_BOUNCE"), null);
  assert.deepEqual(store.escalateEmailSuppression({ reason: "HARD_BOUNCE", scope: "ALL" }, "COMPLAINT"), { reason: "COMPLAINT", scope: "ALL" });
});

test("a repeated unsubscribe on a MARKETING row is a no-op", () => {
  assert.equal(store.escalateEmailSuppression({ reason: "UNSUBSCRIBE", scope: "MARKETING" }, "UNSUBSCRIBE"), null);
});

test("a new address gets the scope for its reason", () => {
  assert.deepEqual(store.escalateEmailSuppression(null, "UNSUBSCRIBE"), { reason: "UNSUBSCRIBE", scope: "MARKETING" });
  assert.deepEqual(store.escalateEmailSuppression(null, "COMPLAINT"), { reason: "COMPLAINT", scope: "ALL" });
});

test("unknown stored values are treated as already most severe (fail closed)", () => {
  assert.equal(store.escalateEmailSuppression({ reason: "SOMETHING_NEW", scope: "ALL" }, "UNSUBSCRIBE"), null);
});
