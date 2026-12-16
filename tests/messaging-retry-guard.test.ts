// Retry guard classification: a stored failure that may mean the provider already accepted the message must
// block automatic resend. Clear rejections stay retryable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryOutcomeUncertain } from "../lib/communication/retry-recipient-guard";

test("a Meta request that may have reached Meta is uncertain (no auto-resend)", () => {
  assert.equal(deliveryOutcomeUncertain("META_WHATSAPP_REQUEST_FAILED_UNCERTAIN  timeout"), true);
  assert.equal(deliveryOutcomeUncertain("META_WHATSAPP_REQUEST_FAILED_UNCERTAIN  network error"), true);
  assert.equal(deliveryOutcomeUncertain("META_WHATSAPP_INVALID_RESPONSE"), true);
});

test("a Meta 4xx validation rejection is a clear failure and stays retryable", () => {
  assert.equal(deliveryOutcomeUncertain("META_WHATSAPP_REQUEST_FAILED  400/100: (#100) Invalid parameter"), false);
  assert.equal(deliveryOutcomeUncertain("META_WHATSAPP_REQUEST_FAILED  429/4: rate limited"), false);
});

test("the executor's uncertain markers are recognised", () => {
  assert.equal(deliveryOutcomeUncertain("DELIVERY_OUTCOME_UNCERTAIN"), true);
  assert.equal(deliveryOutcomeUncertain("DELIVERY_OUTCOME_UNCERTAIN  PROVIDER_ACCEPTED_ARCHIVE_WRITE_FAILED"), true);
  assert.equal(deliveryOutcomeUncertain("TIMEOUT: upstream"), true);
  assert.equal(deliveryOutcomeUncertain("HTTP_503"), true);
});

test("configuration and validation failures are not uncertain", () => {
  assert.equal(deliveryOutcomeUncertain("META_WHATSAPP_NOT_CONFIGURED"), false);
  assert.equal(deliveryOutcomeUncertain("INVALID_CONTACT"), false);
  assert.equal(deliveryOutcomeUncertain("META_TEMPLATE_REQUIRED"), false);
  assert.equal(deliveryOutcomeUncertain(null), false);
  assert.equal(deliveryOutcomeUncertain(undefined), false);
  assert.equal(deliveryOutcomeUncertain(""), false);
});

test("the marker must start the message, not appear inside it", () => {
  assert.equal(deliveryOutcomeUncertain("ELASTIC_EMAIL_REJECTED  saw TIMEOUT earlier"), false);
  assert.equal(deliveryOutcomeUncertain("TIMEOUTX"), false);
});
