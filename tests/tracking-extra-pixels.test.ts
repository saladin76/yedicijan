import test from "node:test";
import assert from "node:assert/strict";
import {
  collectPixelIds,
  validateExtraPixelBody,
  EXTRA_PIXEL_NAME_MAX_LENGTH,
} from "@/lib/tracking/extra-pixel-rules";

test("create: a valid pixel is accepted for each platform, trimmed, enabled by default", () => {
  const cases: Array<[string, string]> = [
    ["META", "1234567890123456"],
    ["TIKTOK", "C1ABCDEFGHIJKLMNOP"],
    ["X", "o1abc2def"],
    ["GA4", "G-ABC123XYZ"],
    ["GOOGLE_ADS", "AW-123456789"],
  ];
  for (const [platform, pixelId] of cases) {
    const result = validateExtraPixelBody({ platform, name: "  حملة  ", pixelId: ` ${pixelId} ` }, { mode: "create" });
    assert.equal(result.ok, true, `${platform} should be accepted`);
    if (result.ok) {
      assert.equal(result.value.platform, platform);
      assert.equal(result.value.name, "حملة");
      assert.equal(result.value.pixelId, pixelId);
      assert.equal(result.value.enabled, true);
    }
  }
});

test("create: wrong id format is rejected for the platform, so it never reaches a page script", () => {
  const bad: Array<[string, string]> = [
    ["META", "12ab34"],
    ["META", "123456789012345678901234"],
    ["GA4", "AW-123456"],
    ["GOOGLE_ADS", "G-ABC123"],
    ["GOOGLE_ADS", "AW-12"],
    ["TIKTOK", "abc;alert(1)"],
    ["X", "o1-abc"],
  ];
  for (const [platform, pixelId] of bad) {
    assert.deepEqual(
      validateExtraPixelBody({ platform, name: "x", pixelId }, { mode: "create" }),
      { ok: false, error: "INVALID_PIXEL_ID" },
      `${platform} ${pixelId}`,
    );
  }
});

test("create: unknown platform and empty or overlong names are rejected", () => {
  assert.deepEqual(validateExtraPixelBody({ platform: "SNAP", name: "x", pixelId: "123456" }, { mode: "create" }), { ok: false, error: "INVALID_PLATFORM" });
  assert.deepEqual(validateExtraPixelBody({ platform: "META", name: "   ", pixelId: "1234567890" }, { mode: "create" }), { ok: false, error: "INVALID_NAME" });
  assert.deepEqual(
    validateExtraPixelBody({ platform: "META", name: "a".repeat(EXTRA_PIXEL_NAME_MAX_LENGTH + 1), pixelId: "1234567890" }, { mode: "create" }),
    { ok: false, error: "INVALID_NAME" },
  );
});

test("update: only the fields sent are checked, and the platform stays fixed", () => {
  assert.deepEqual(validateExtraPixelBody({ enabled: false }, { mode: "update", currentPlatform: "META" }), { ok: true, value: { enabled: false } });
  assert.deepEqual(validateExtraPixelBody({ name: "جديد" }, { mode: "update", currentPlatform: "GA4" }), { ok: true, value: { name: "جديد" } });
  // The id format follows the platform stored on the row, not anything sent in the body.
  assert.deepEqual(
    validateExtraPixelBody({ pixelId: "G-ABC123", platform: "META" }, { mode: "update", currentPlatform: "GA4" }),
    { ok: true, value: { pixelId: "G-ABC123" } },
  );
  assert.deepEqual(validateExtraPixelBody({ pixelId: "1234" }, { mode: "update", currentPlatform: "META" }), { ok: false, error: "INVALID_PIXEL_ID" });
  assert.deepEqual(validateExtraPixelBody({}, { mode: "update", currentPlatform: "META" }), { ok: false, error: "NOTHING_TO_UPDATE" });
  assert.deepEqual(validateExtraPixelBody({ enabled: "yes" }, { mode: "update", currentPlatform: "META" }), { ok: false, error: "INVALID_ENABLED" });
});

test("collectPixelIds: legacy id first, then enabled extras of the same platform, without duplicates", () => {
  const extras = [
    { platform: "META", pixelId: "111111111111" },
    { platform: "TIKTOK", pixelId: "TIKTOKAAAAAAAAAAAA" },
    { platform: "META", pixelId: "222222222222" },
    { platform: "META", pixelId: "111111111111" },
  ];
  assert.deepEqual(collectPixelIds("META", "999999999999", extras), ["999999999999", "111111111111", "222222222222"]);
  assert.deepEqual(collectPixelIds("META", null, extras), ["111111111111", "222222222222"]);
  assert.deepEqual(collectPixelIds("TIKTOK", "TIKTOKAAAAAAAAAAAA", extras), ["TIKTOKAAAAAAAAAAAA"]);
  assert.deepEqual(collectPixelIds("X", null, extras), []);
});

test("no fixed cap: the rules accept any number of pixels for one platform", () => {
  const extras = Array.from({ length: 500 }, (_, i) => ({ platform: "META", pixelId: String(100000 + i) }));
  assert.equal(collectPixelIds("META", null, extras).length, 500);
});
