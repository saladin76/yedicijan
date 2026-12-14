// Meta WhatsApp webhook: the X-Hub-Signature-256 check applies in every environment, and a missing
// app secret fails closed with 503. The signature helper and the route are loaded with stubbed
// server-only dependencies (runtime-config imports "server-only", which is not available under node).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createHmac } from "node:crypto";
import * as nodeCrypto from "node:crypto";
import ts from "typescript";

type Row = Record<string, any>;
function load(file: string, dependencies: Row): Row {
  const loaded = { exports: {} as Row };
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  new vm.Script(source).runInNewContext({
    module: loaded,
    exports: loaded.exports,
    Buffer, Promise, Error, TypeError, JSON, Object, Array, Number, String, Map, Set, RegExp, Math, Date,
    console: { error() {}, warn() {}, log() {} },
    process: { env: { NODE_ENV: "development" } },
    require: (id: string) => {
      if (id in dependencies) return dependencies[id];
      throw new Error(`unexpected import in fixture: ${id}`);
    },
  });
  return loaded.exports;
}

const ROOT = `${process.cwd()}/`;
const SECRET = "app-secret-fixture";
const BODY = JSON.stringify({ object: "whatsapp_business_account", entry: [] });
const sign = (body: string, secret = SECRET) => "sha256=" + createHmac("sha256", secret).update(body, "utf8").digest("hex");
const configured = { configured: true, reason: null, values: { appSecret: SECRET, verifyToken: "verify-fixture" } } as Row;
const unconfigured = { configured: false, reason: "NOT_SAVED", values: null } as Row;
const decryptFailed = { configured: false, reason: "INTEGRATION_DECRYPTION_FAILED", values: null } as Row;

const webhooks = load(`${ROOT}lib/communication/providers/meta-whatsapp/webhooks.ts`, {
  "node:crypto": nodeCrypto,
  "../../runtime-config": { getActiveMetaWebhookConfig: async () => unconfigured },
  "./errors": { scrubSecrets: (value: string) => value },
});
const verify = webhooks.verifyWebhookSignature as (body: string, header: string | null, runtime: Row) => Promise<string>;

test("signature helper: valid HMAC is valid; wrong secret, tampered body or missing header is invalid", async () => {
  assert.equal(await verify(BODY, sign(BODY), configured), "valid");
  assert.equal(await verify(BODY, sign(BODY, "other-secret"), configured), "invalid");
  assert.equal(await verify(BODY + " ", sign(BODY), configured), "invalid");
  assert.equal(await verify(BODY, null, configured), "invalid");
  assert.equal(await verify(BODY, "sha256=zz", configured), "invalid");
});

test("signature helper: a missing app secret is 'unconfigured', a failed decryption is 'error'", async () => {
  assert.equal(await verify(BODY, sign(BODY), unconfigured), "unconfigured");
  assert.equal(await verify(BODY, sign(BODY), decryptFailed), "error");
});

function route(signatureFor: (raw: string) => Row) {
  const json = (body: unknown, init: Row = {}) => ({ body, status: init.status ?? 200 });
  const webhookService = { processWhatsappEvents: async () => ({ persistenceErrors: 0, processed: 0 }) };
  const webhookModule = {
    verifyWebhookChallenge: async () => null,
    verifyWebhookSignature: (raw: string, header: string | null) => verify(raw, header, signatureFor(raw)),
    parseWebhookPayload: (payload: unknown) => payload,
  };
  return load(`${ROOT}app/api/webhooks/meta/whatsapp/route.ts`, {
    "next/server": { NextRequest: class {}, NextResponse: { json } },
    "@/lib/communication/providers/meta-whatsapp/webhooks": webhookModule,
    "@/lib/communication/webhook-service": webhookService,
  });
}

function request(body: string, signature: string | null) {
  return { text: async () => body, headers: { get: (name: string) => (name.toLowerCase() === "x-hub-signature-256" ? signature : null) } };
}

for (const nodeEnv of ["development", "production"]) {
  test(`POST in ${nodeEnv}: a valid signature is stored (200)`, async () => {
    const previous = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = nodeEnv;
    try {
      const { POST } = route(() => configured);
      const res = await POST(request(BODY, sign(BODY)));
      assert.equal(res.status, 200);
      assert.equal(res.body.signatureVerified, true);
    } finally { (process.env as Record<string, string>).NODE_ENV = previous; }
  });

  test(`POST in ${nodeEnv}: an unsigned request is refused and nothing is stored`, async () => {
    const previous = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = nodeEnv;
    try {
      const { POST } = route(() => configured);
      assert.equal((await POST(request(BODY, null))).status, 401);
      assert.equal((await POST(request(BODY, sign(BODY, "wrong")))).status, 401);
    } finally { (process.env as Record<string, string>).NODE_ENV = previous; }
  });

  test(`POST in ${nodeEnv}: a missing app secret fails closed with 503 even when unsigned`, async () => {
    const previous = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = nodeEnv;
    try {
      const { POST } = route(() => unconfigured);
      const res = await POST(request(BODY, null));
      assert.equal(res.status, 503);
      assert.equal(res.body.error, "signature verification not configured");
      assert.equal((await POST(request(BODY, sign(BODY)))).status, 503);
    } finally { (process.env as Record<string, string>).NODE_ENV = previous; }
  });
}
