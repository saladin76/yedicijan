import test from "node:test";
import assert from "node:assert/strict";
import { recipientExclusionReason, previewConsentForLegacyDonor } from "../lib/communication/campaign-audience-accounting";

const donor = { email: "donor@example.org", phone: "+905306516549" };

test("a campaign email requires emailOptIn === true", () => {
  assert.equal(recipientExclusionReason(donor, "EMAIL", { emailOptIn: true }), null);
  assert.equal(recipientExclusionReason(donor, "EMAIL", { emailOptIn: false }), "EMAIL_OPT_IN_REQUIRED");
  assert.equal(recipientExclusionReason(donor, "EMAIL", { emailOptIn: undefined }), "EMAIL_OPT_IN_REQUIRED");
});

test("a campaign email with no communication profile is held for review, not sent", () => {
  assert.equal(recipientExclusionReason(donor, "EMAIL", null), "NEEDS_CONSENT_REVIEW");
  assert.equal(recipientExclusionReason(donor, "EMAIL", undefined), "NEEDS_CONSENT_REVIEW");
});

test("doNotContact and email suppression sources still block even with emailOptIn true", () => {
  assert.equal(recipientExclusionReason(donor, "EMAIL", { doNotContact: true, emailOptIn: true }), "DO_NOT_CONTACT");
  assert.equal(
    recipientExclusionReason(donor, "EMAIL", { emailOptIn: true, consentSource: "elastic-email:complaint" }),
    "DO_NOT_CONTACT",
  );
  assert.equal(
    recipientExclusionReason(donor, "EMAIL", { emailOptIn: true, consentSource: "email-unsubscribe" }),
    "DO_NOT_CONTACT",
  );
});

test("missing email is still MISSING_CONTACT before any opt-in check", () => {
  assert.equal(recipientExclusionReason({ email: "" }, "EMAIL", { emailOptIn: true }), "MISSING_CONTACT");
});

test("SMS and WhatsApp rules are unchanged", () => {
  assert.equal(recipientExclusionReason(donor, "SMS", { smsOptIn: true }), null);
  assert.equal(recipientExclusionReason(donor, "SMS", { smsOptIn: false }), "SMS_OPT_IN_REQUIRED");
  assert.equal(recipientExclusionReason(donor, "WHATSAPP", { whatsappOptIn: true }), null);
  assert.equal(recipientExclusionReason(donor, "WHATSAPP", { whatsappOptIn: false }), "WHATSAPP_OPT_IN_REQUIRED");
});

test("the legacy preview profile agrees with the send-time check for a donor without a profile", () => {
  const legacy = previewConsentForLegacyDonor({ email: "a@b.org", emailNotifications: true }, "EMAIL", null);
  assert.equal(recipientExclusionReason({ email: "a@b.org" }, "EMAIL", legacy), null);
  const optedOut = previewConsentForLegacyDonor({ email: "a@b.org", emailNotifications: false }, "EMAIL", null);
  assert.equal(recipientExclusionReason({ email: "a@b.org" }, "EMAIL", optedOut), "EMAIL_OPT_IN_REQUIRED");
});
