// Meta Graph request classification: a request that may have reached Meta must be "uncertain" (never auto-resent),
// while clear rejections stay definite failures. Also covers the per-request timeout.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { graphFetch, GRAPH_REQUEST_TIMEOUT_MS } from "../lib/communication/providers/meta-whatsapp/graph";
import { META_REASONS } from "../lib/communication/providers/meta-whatsapp/errors";
import type { MetaGraphConfig } from "../lib/communication/providers/meta-whatsapp/types";

const config = { accessToken: "EAAtestsecrettoken0000000000", graphVersion: "v20.0" } as unknown as MetaGraphConfig;
const realFetch = globalThis.fetch;

function stubFetch(impl: (url: string, init: RequestInit) => Promise<Response>) {
  globalThis.fetch = impl as typeof fetch;
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => {
  globalThis.fetch = realFetch;
});

test("a dropped connection is uncertain, not a definite failure", async () => {
  stubFetch(async () => { throw new TypeError("fetch failed"); });
  const r = await graphFetch(config, "123/messages", { method: "POST", body: "{}" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.REQUEST_UNCERTAIN);
  assert.equal(r.retryable, true);
});

test("a 5xx after the request was sent is uncertain", async () => {
  stubFetch(async () => json(500, { error: { message: "internal", code: 1 } }));
  const r = await graphFetch(config, "123/messages", { method: "POST" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.REQUEST_UNCERTAIN);
});

test("a 400 validation rejection stays a definite, non-retryable failure", async () => {
  stubFetch(async () => json(400, { error: { message: "(#100) Invalid parameter", code: 100 } }));
  const r = await graphFetch(config, "123/messages", { method: "POST" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.REQUEST_FAILED);
  assert.equal(r.retryable, false);
});

test("a 429 throttle stays a definite, retryable failure (Meta rejects before processing)", async () => {
  stubFetch(async () => json(429, { error: { message: "rate limited", code: 4 } }));
  const r = await graphFetch(config, "123/messages", { method: "POST" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.REQUEST_FAILED);
  assert.equal(r.retryable, true);
});

test("401 stays UNAUTHORIZED", async () => {
  stubFetch(async () => json(401, { error: { message: "bad token", code: 190 } }));
  const r = await graphFetch(config, "123/messages", { method: "POST" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.UNAUTHORIZED);
});

test("a 2xx with an unreadable body is uncertain", async () => {
  stubFetch(async () => new Response("<html>gateway</html>", { status: 200 }));
  const r = await graphFetch(config, "123/messages", { method: "POST" });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.REQUEST_UNCERTAIN);
});

test("a clean 2xx returns the parsed body", async () => {
  stubFetch(async () => json(200, { messages: [{ id: "wamid.1" }] }));
  const r = await graphFetch(config, "123/messages", { method: "POST" });
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.data, { messages: [{ id: "wamid.1" }] });
});

test("every request carries an abort signal (default ceiling of 20s)", async () => {
  assert.equal(GRAPH_REQUEST_TIMEOUT_MS, 20_000);
  let seen: AbortSignal | undefined;
  stubFetch(async (_url, init) => {
    seen = init.signal ?? undefined;
    return json(200, { ok: true });
  });
  await graphFetch(config, "123", { method: "GET" });
  assert.ok(seen instanceof AbortSignal);
  assert.equal(seen.aborted, false);
});

test("a stalled request is aborted and classified as uncertain", async () => {
  stubFetch((_url, init) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  }));
  const caller = AbortSignal.timeout(20);
  const r = await graphFetch(config, "123/messages", { method: "POST", signal: caller });
  assert.equal(r.ok, false);
  if (r.ok) return;
  assert.equal(r.reason, META_REASONS.REQUEST_UNCERTAIN);
  assert.equal(r.detail, "network error");
});

test("a caller signal that fires aborts the in-flight fetch", async () => {
  let aborted = false;
  stubFetch((_url, init) => new Promise<Response>((_resolve, reject) => {
    init.signal?.addEventListener("abort", () => {
      aborted = true;
      reject(new DOMException("aborted", "AbortError"));
    });
  }));
  const controller = new AbortController();
  const pending = graphFetch(config, "123/messages", { method: "POST", signal: controller.signal });
  controller.abort();
  const r = await pending;
  assert.equal(aborted, true);
  assert.equal(r.ok, false);
});
