import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const pixels = fs.readFileSync("components/TrackingPixels.tsx", "utf8");
const deferred = fs.readFileSync("components/DeferredGTM.tsx", "utf8");
const rootDoc = fs.readFileSync("components/root/RootDocument.tsx", "utf8");

test("no raw email, phone or name is handed to gtag, GA4 params or TikTok identify", () => {
  assert.doesNotMatch(pixels, /ga4\.(email|phone|first_name|last_name|gender|date_of_birth|city|state|zip)\s*=/);
  assert.doesNotMatch(pixels, /identify\(\{[^}]*\bemail:\s*u\.email/);
  assert.doesNotMatch(pixels, /phone_number:\s*u\.phone/);
  assert.match(pixels, /ga4\.email_sha256\s*=\s*h\.email/);
  assert.match(pixels, /phone_number:\s*hashed\.phone/);
});

test("the GA4 event name and the TikTok/Meta event maps are still used unchanged", () => {
  assert.match(pixels, /window\.gtag\("event", ga4EventName, \{ \.\.\.ga4, send_to: id \}\)/);
  assert.match(pixels, /api\.track\(tiktokEventName, ttqPayload\)/);
  assert.match(pixels, /ttqApis\(tiktokIds\)/);
  assert.match(pixels, /window\.fbq\("track", metaEventName, fbData/);
});

test("browser pixels are gated: Meta, TikTok and X on marketing; GA4 and Vercel on analytics", () => {
  assert.match(pixels, /marketingOk && metaIds\.length && window\.fbq && metaEventName/);
  assert.match(pixels, /marketingOk && tiktokIds\.length && window\.ttq && tiktokEventName/);
  assert.match(pixels, /marketingOk && xIds\.length && window\.twq/);
  assert.match(pixels, /analyticsOk && ga4Ids\.length && window\.gtag && ga4EventName/);
  assert.match(pixels, /analyticsOk && VERCEL_FORWARDED_EVENTS\.has/);
});

test("nothing is sent from sendCanonical (including the /api/track relay) without any consent", () => {
  const start = pixels.indexOf("const sendCanonical = useCallback(");
  const body = pixels.slice(start, pixels.indexOf("// ── Public API", start));
  assert.match(body, /if \(!hasAnyConsent\(consent\)\) return;/);
  assert.ok(body.indexOf("if (!hasAnyConsent(consent)) return;") < body.indexOf("fetch(\"/api/track\""));
});

test("the config fetch and script injection wait for consent", () => {
  const start = pixels.indexOf("const loadWhenConsented");
  assert.ok(start > 0);
  assert.match(pixels.slice(start, start + 300), /if \(!hasAnyConsent\(readConsent\(\)\)\) return;/);
  assert.match(pixels, /\[config, consentVersion\]/);
});

test("GTM and ContentSquare load only when both analytics and marketing are granted", () => {
  assert.match(deferred, /hasConsent\(state, "analytics"\) && hasConsent\(state, "marketing"\)/);
  assert.match(deferred, /if \(!gtmAllowed\(\)\) return;/);
});

test("RootDocument: no unconditional GTM noscript iframe, and Clarity and engagement sit behind analytics consent", () => {
  assert.doesNotMatch(rootDoc, /ns\.html\?id=/);
  assert.match(rootDoc, /<ConsentGate category="analytics">[\s\S]*<MicrosoftClarity \/>[\s\S]*<EngagementInstrumentation \/>[\s\S]*<\/ConsentGate>/);
});

test("additional pixels: every enabled id of a platform is loaded and receives the events", () => {
  // Several ids per platform are read through one helper, so the legacy id and the dashboard pixels share a path.
  assert.match(pixels, /function pixelIdsFor\(c: TrackingConfig \| null \| undefined, platform: ExtraPixelPlatform\): string\[\]/);
  assert.match(pixels, /collectPixelIds\(platform, primary, c\.extraPixels \?\? \[\]\)/);
  // Meta: one bootstrap, then one init per id; fbq sends each event to every initialised id.
  assert.match(pixels, /fbq\("init", id\);/);
  // Google Analytics and Google Ads share the gtag loader; each id is configured once.
  assert.match(pixels, /gtag\("config", id, \{ send_page_view: true \}\)/);
  assert.match(pixels, /window\.gtag\("config", id\);/);
  // Every id is loaded in the TikTok and X scripts; ids are reduced to a safe character set first.
  assert.match(pixels, /\$\{loads\}ttq\.page\(\);/);
  assert.match(pixels, /twq\("config","\$\{safePixelId\(id\)\}"\);/);
  // Event firing: X sends once per id, and a donation counts when any Meta id is present.
  assert.match(pixels, /for \(const id of xIds\) \{/);
  assert.match(pixels, /if \(!pixelIdsFor\(configRef\.current, "META"\)\.length\) return false;/);
});

test("additional pixel names never reach the browser: the public config carries only platform and id", () => {
  const settings = fs.readFileSync("lib/tracking/tracking-settings.ts", "utf8");
  assert.match(settings, /return rows\.map\(\(row\) => \(\{ platform: row\.platform, pixelId: row\.pixelId \}\)\);/);
  assert.doesNotMatch(settings, /extraPixels[^;]*name:/);
});

