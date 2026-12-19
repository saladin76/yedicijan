import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { encryptSecretValue, MarketingSecretError } from "../lib/marketing/secrets";
import { syncMeta } from "../lib/marketing/sync/meta";
import { syncGa4 } from "../lib/marketing/sync/ga4";
import { syncGoogleAds } from "../lib/marketing/sync/google-ads";
import { syncTikTok } from "../lib/marketing/sync/tiktok";
import { syncX } from "../lib/marketing/sync/x";
import { searchCredentials } from "../lib/marketing/google-search/client";

const ROOT = path.resolve(__dirname, "..");
const KEY = crypto.randomBytes(32).toString("base64");

/** Runs fn with MARKETING_SECRET_KEY set to `value` (or unset), restoring the previous value afterwards. */
async function withKey<T>(value: string | undefined, fn: () => Promise<T> | T): Promise<T> {
  const saved = process.env.MARKETING_SECRET_KEY;
  if (value === undefined) delete process.env.MARKETING_SECRET_KEY;
  else process.env.MARKETING_SECRET_KEY = value;
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env.MARKETING_SECRET_KEY;
    else process.env.MARKETING_SECRET_KEY = saved;
  }
}

const window = { dateFrom: new Date("2026-01-01T00:00:00Z"), dateTo: new Date("2026-01-02T00:00:00Z") };

/** Minimal connection row: every secret column null unless overridden. */
function connection(extra: Record<string, unknown>) {
  return {
    id: "conn_1",
    name: "test",
    category: "ADS",
    enabled: true,
    accountId: "1234567890",
    appId: null,
    managerAccountId: null,
    advertiserId: "adv-1",
    pixelId: "pix-1",
    accessToken: null,
    refreshToken: null,
    authToken: null,
    appSecret: null,
    clientSecret: null,
    developerToken: null,
    apiSecret: null,
    ...extra,
  };
}

test("stub sync clients treat encrypted stored secrets as present and never echo ciphertext", async () => {
  await withKey(KEY, async () => {
    const enc = encryptSecretValue("plain-access-token-value");
    const conn = (extra: Record<string, unknown>) => connection(extra) as unknown as Parameters<typeof syncX>[0]["connection"];
    const tiktok = await syncTikTok({ connection: conn({ accessToken: enc }), ...window });
    const x = await syncX({ connection: conn({ accessToken: enc }), ...window });
    const ga4 = await syncGa4({ connection: conn({ apiSecret: enc }), ...window });
    const gads = await syncGoogleAds({
      connection: conn({ developerToken: enc, clientSecret: enc, refreshToken: enc, appId: "client-id" }),
      ...window,
    });
    assert.equal(tiktok.status, "NOT_IMPLEMENTED");
    assert.equal(x.status, "NOT_IMPLEMENTED");
    assert.equal(ga4.status, "NOT_IMPLEMENTED");
    assert.equal(gads.status, "NOT_IMPLEMENTED");
    assert.ok(!JSON.stringify([tiktok, x, ga4, gads]).includes("v1:"));
  });
});

test("stub sync clients report missing config when the stored secret is empty", async () => {
  await withKey(KEY, async () => {
    const result = await syncTikTok({ connection: connection({ accessToken: null }) as never, ...window });
    assert.equal(result.status, "MISSING_CONFIG");
    assert.deepEqual(result.missingRequiredFields, ["accessToken"]);
  });
});

test("sync clients fail closed when the key is missing and a secret is stored", async () => {
  const enc = await withKey(KEY, () => encryptSecretValue("plain-access-token-value"));
  await withKey(undefined, async () => {
    await assert.rejects(
      syncX({ connection: connection({ accessToken: enc }) as never, ...window }),
      (e: unknown) => e instanceof MarketingSecretError,
    );
  });
});

test("Meta sync sends the decrypted access token and app-secret proof to Graph, never the ciphertext", async () => {
  const token = "EAAB-meta-token-9876";
  const appSecret = "meta-app-secret-5432";
  const encToken = await withKey(KEY, () => encryptSecretValue(token));
  const encSecret = await withKey(KEY, () => encryptSecretValue(appSecret));
  const seen: string[] = [];
  const savedFetch = globalThis.fetch;
  globalThis.fetch = (async (input: unknown) => {
    seen.push(String(input));
    return new Response(JSON.stringify({ data: [] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  try {
    const result = await withKey(KEY, () =>
      syncMeta({
        connection: connection({ platform: "META", accessToken: encToken, appSecret: encSecret }) as never,
        ...window,
      }),
    );
    assert.equal(result.status, "SUCCESS");
    assert.ok(seen.length >= 3, "expected Graph insight calls");
    for (const url of seen) {
      assert.ok(url.includes(`access_token=${token}`), "decrypted access token is sent to Graph");
      assert.ok(url.includes("appsecret_proof="), "app secret proof is sent to Graph");
      assert.ok(!url.includes("v1%3A") && !url.includes("v1:"), "ciphertext is never sent to Graph");
      assert.ok(!url.includes(appSecret), "raw app secret is never placed in the URL");
    }
  } finally {
    globalThis.fetch = savedFetch;
  }
});

test("searchCredentials decrypts the developer token, OAuth client secret and refresh token for server-side calls", async () => {
  const creds = await withKey(KEY, () =>
    searchCredentials(
      connection({
        accountId: "123-456-7890",
        appId: "oauth-client-id",
        developerToken: encryptSecretValue("dev-token-abcdef"),
        clientSecret: encryptSecretValue("oauth-client-secret-xyz"),
        refreshToken: encryptSecretValue("refresh-token-123456"),
      }) as never,
    ),
  );
  assert.equal(creds.developerToken, "dev-token-abcdef");
  assert.equal(creds.clientSecret, "oauth-client-secret-xyz");
  assert.equal(creds.refreshToken, "refresh-token-123456");
  assert.equal(creds.clientId, "oauth-client-id");
});

test("admin routes write secrets through applySecretField and read them through readStoredSecret", () => {
  const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

  const googleSearch = read("app/api/admin/google-search/accounts/route.ts");
  assert.match(googleSearch, /applySecretField\(secretPatch, key, input\[key\]\)/);
  assert.doesNotMatch(googleSearch, /Object\.fromEntries\(\(\["clientSecret"/);

  const aiAssistant = read("app/api/admin/marketing/ai-assistant/route.ts");
  assert.match(aiAssistant, /applySecretField\(keyPatch, "accessToken", d\.keyValue\)/);
  assert.doesNotMatch(aiAssistant, /accessToken: d\.keyValue/);
  assert.doesNotMatch(aiAssistant, /maskSecret\(row\.accessToken\)|maskSecret\(saved\.accessToken\)/);

  const googleAds = read("app/api/admin/google-analytics/google-ads/route.ts");
  assert.doesNotMatch(googleAds, /clientSecret: connection\.clientSecret \|\|/);
  assert.match(googleAds, /readStoredSecret\(connection\.clientSecret\)/);

  const pixels = read("app/api/admin/marketing-platform-connections/[id]/apply-to-pixels/route.ts");
  assert.match(pixels, /accessToken: readStoredSecret\(row\.accessToken\)/);

  const testRoute = read("app/api/admin/marketing-platform-connections/[id]/test/route.ts");
  assert.match(testRoute, /readStoredSecret\(row\.authToken\)/);
  assert.doesNotMatch(testRoute, /row\.accountId, row\.authToken/);
});
