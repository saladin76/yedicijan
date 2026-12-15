// Pure rules for additional tracking pixels (many per platform, each with a name).
// No database or server imports: this module is shared by the admin API and the browser loader.

export const EXTRA_PIXEL_PLATFORMS = ["META", "TIKTOK", "X", "GA4", "GOOGLE_ADS"] as const;
export type ExtraPixelPlatform = (typeof EXTRA_PIXEL_PLATFORMS)[number];

export const EXTRA_PIXEL_PLATFORM_LABELS: Record<ExtraPixelPlatform, string> = {
  META: "Meta (Facebook)",
  TIKTOK: "TikTok",
  X: "X (Twitter)",
  GA4: "Google Analytics 4",
  GOOGLE_ADS: "Google Ads",
};

// Format of the public identifier per platform. Anything else is rejected before it is stored
// or injected into a page script.
const PIXEL_ID_PATTERNS: Record<ExtraPixelPlatform, RegExp> = {
  META: /^\d{5,20}$/,
  TIKTOK: /^[A-Za-z0-9]{8,40}$/,
  X: /^[A-Za-z0-9]{4,20}$/,
  GA4: /^G-[A-Z0-9]{4,20}$/i,
  GOOGLE_ADS: /^AW-\d{6,20}$/,
};

export const EXTRA_PIXEL_NAME_MAX_LENGTH = 80;

export function isExtraPixelPlatform(value: unknown): value is ExtraPixelPlatform {
  return typeof value === "string" && (EXTRA_PIXEL_PLATFORMS as readonly string[]).includes(value);
}

export type ExtraPixelFields = {
  platform: ExtraPixelPlatform;
  name: string;
  pixelId: string;
  enabled: boolean;
};

export type ExtraPixelValidation =
  | { ok: true; value: Partial<ExtraPixelFields> }
  | { ok: false; error: "INVALID_PLATFORM" | "INVALID_NAME" | "INVALID_PIXEL_ID" | "INVALID_ENABLED" | "NOTHING_TO_UPDATE" };

/**
 * Validates a create or update body.
 * - create: every field is required, and `platform` must be one of the known platforms.
 * - update: only the fields present are checked. `platform` is fixed after creation, so it is
 *   taken from `currentPlatform` and used to validate the pixel id format.
 */
export function validateExtraPixelBody(
  body: Record<string, unknown>,
  options: { mode: "create" } | { mode: "update"; currentPlatform: ExtraPixelPlatform },
): ExtraPixelValidation {
  const value: Partial<ExtraPixelFields> = {};

  let platform: ExtraPixelPlatform | null = null;
  if (options.mode === "create") {
    if (!isExtraPixelPlatform(body.platform)) return { ok: false, error: "INVALID_PLATFORM" };
    platform = body.platform;
    value.platform = platform;
  } else {
    platform = options.currentPlatform;
  }

  if (options.mode === "create" || "name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > EXTRA_PIXEL_NAME_MAX_LENGTH) return { ok: false, error: "INVALID_NAME" };
    value.name = name;
  }

  if (options.mode === "create" || "pixelId" in body) {
    const pixelId = typeof body.pixelId === "string" ? body.pixelId.trim() : "";
    if (!PIXEL_ID_PATTERNS[platform].test(pixelId)) return { ok: false, error: "INVALID_PIXEL_ID" };
    value.pixelId = pixelId;
  }

  if (options.mode === "create" && body.enabled === undefined) {
    value.enabled = true;
  } else if ("enabled" in body) {
    if (typeof body.enabled !== "boolean") return { ok: false, error: "INVALID_ENABLED" };
    value.enabled = body.enabled;
  }

  if (options.mode === "update" && Object.keys(value).length === 0) {
    return { ok: false, error: "NOTHING_TO_UPDATE" };
  }

  return { ok: true, value };
}

/**
 * Pixel ids to load for one platform: the legacy primary id from TrackingSettings first, then
 * every enabled additional pixel of that platform. Duplicates are removed, so the same id is
 * never initialised twice.
 */
export function collectPixelIds(
  platform: ExtraPixelPlatform,
  primaryId: string | null | undefined,
  extras: ReadonlyArray<{ platform: string; pixelId: string }>,
): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const add = (id: string | null | undefined) => {
    const trimmed = typeof id === "string" ? id.trim() : "";
    if (!trimmed || seen.has(trimmed)) return;
    seen.add(trimmed);
    ids.push(trimmed);
  };
  add(primaryId);
  for (const extra of extras) {
    if (extra.platform === platform) add(extra.pixelId);
  }
  return ids;
}
