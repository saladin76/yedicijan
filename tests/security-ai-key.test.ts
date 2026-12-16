// The AI provider must use the key an admin saved in the dashboard (encrypted), fall back to the
// server env only when nothing is saved, respect the saved enabled switch, and never expose the key.
import test from "node:test";
import assert from "node:assert/strict";
import { AiConnectionConfig, type AiConnectionRecord } from "../lib/ai/core/connection-config";
import { generateOpenAiDraft, getOpenAiProviderStatusResolved } from "../lib/ai/core/openai-provider";

const CRYPTO_ENV = { INTEGRATION_SETTINGS_ENCRYPTION_KEY: "a".repeat(64), DATABASE_URL: "mongodb://fixture" };
const DB_KEY = "sk-saved-in-dashboard-0123456789";
const ENV_KEY = "sk-env-fallback-0123456789abcdef";
const context = { systemRole: "test role", title: "Test", key: "marketing" } as never;
const input = { context, prompt: "hello", systemSafety: ["rule"] };

function memoryStore(initial: AiConnectionRecord | null = null) {
  let row = initial;
  return {
    async read() { return row; },
    async replace(expected: string | null, value: AiConnectionRecord) {
      if ((row?.revision ?? null) !== expected) return false;
      row = value;
      return true;
    },
  };
}

function recordingFetch() {
  const calls: { url: string; authorization: string | null }[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), authorization: new Headers(init?.headers).get("Authorization") });
    return new Response(JSON.stringify({ output_text: "draft text" }), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { calls, fetcher };
}

async function savedStore(enabled: boolean) {
  const store = memoryStore();
  const config = new AiConnectionConfig(store, CRYPTO_ENV as unknown as NodeJS.ProcessEnv);
  await config.save({ revision: null, enabled, model: "gpt-4.1-mini", apiKey: DB_KEY });
  return store;
}

test("a key saved in the dashboard is used, and the env key is ignored", async () => {
  const store = await savedStore(true);
  const env = { ...CRYPTO_ENV, OPENAI_API_KEY: ENV_KEY, AI_CORE_ENABLE_EXTERNAL_CALLS: "true" } as unknown as NodeJS.ProcessEnv;
  const config = new AiConnectionConfig(store, env);
  const { calls, fetcher } = recordingFetch();
  const result = await generateOpenAiDraft(input, { runtime: () => config.runtime("core"), fetcher });
  assert.equal(result.mode, "OPENAI");
  assert.equal(result.status, "COMPLETED");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].authorization, `Bearer ${DB_KEY}`);
  assert.equal(calls[0].url, "https://api.openai.com/v1/responses");
});

test("with nothing saved, the env key is the fallback", async () => {
  const config = new AiConnectionConfig(memoryStore(), { OPENAI_API_KEY: ENV_KEY, AI_CORE_ENABLE_EXTERNAL_CALLS: "true" } as unknown as NodeJS.ProcessEnv);
  const { calls, fetcher } = recordingFetch();
  const result = await generateOpenAiDraft(input, { runtime: () => config.runtime("core"), fetcher });
  assert.equal(result.mode, "OPENAI");
  assert.equal(calls[0].authorization, `Bearer ${ENV_KEY}`);
});

test("a saved connection that is switched off makes no external call, even with an env key", async () => {
  const store = await savedStore(false);
  const config = new AiConnectionConfig(store, { ...CRYPTO_ENV, OPENAI_API_KEY: ENV_KEY, AI_CORE_ENABLE_EXTERNAL_CALLS: "true" } as unknown as NodeJS.ProcessEnv);
  const { calls, fetcher } = recordingFetch();
  const result = await generateOpenAiDraft(input, { runtime: () => config.runtime("core"), fetcher });
  assert.equal(result.mode, "SAFE_FALLBACK");
  assert.equal(result.status, "FALLBACK");
  assert.equal(calls.length, 0);
});

test("no key anywhere: safe fallback without a request", async () => {
  const config = new AiConnectionConfig(memoryStore(), {} as unknown as NodeJS.ProcessEnv);
  const { calls, fetcher } = recordingFetch();
  const result = await generateOpenAiDraft(input, { runtime: () => config.runtime("core"), fetcher });
  assert.equal(result.mode, "SAFE_FALLBACK");
  assert.equal(calls.length, 0);
});

test("the key never appears in the answer, the status or the snapshot returned to clients", async () => {
  const store = await savedStore(true);
  const config = new AiConnectionConfig(store, { ...CRYPTO_ENV } as unknown as NodeJS.ProcessEnv);
  const { fetcher } = recordingFetch();
  const result = await generateOpenAiDraft(input, { runtime: () => config.runtime("core"), fetcher });
  const snapshot = await config.snapshot();
  const failing = (async () => new Response("{}", { status: 500 })) as typeof fetch;
  const failed = await generateOpenAiDraft(input, { runtime: () => config.runtime("core"), fetcher: failing });
  for (const text of [JSON.stringify(result), JSON.stringify(snapshot), JSON.stringify(failed)]) {
    assert.equal(text.includes(DB_KEY), false);
  }
  assert.equal(snapshot.keyPresent, true);
});

test("the resolved status reports env readiness without exposing a key", async () => {
  const status = await getOpenAiProviderStatusResolved();
  assert.equal(typeof status.mode, "string");
  assert.equal(JSON.stringify(status).includes("sk-"), false);
});
