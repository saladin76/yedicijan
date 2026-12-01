import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeDocumentPhone } from "../../lib/certificates/phone";

// Ported from Minber al-Aqsa's gift-transport-and-certificate.test.ts (transport part only), adapted to
// lib/certificates/document-whatsapp.ts. Minber's gift-donation cases (#320: gift tokens, gift templates,
// gift certificates) are not ported with the feature.

function fixtureModule<T>(path: string, modules: Record<string, unknown>): T {
  const compiled = ts.transpileModule(readFileSync(path, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(compiled, { module: loaded, exports: loaded.exports, URL, Date, Buffer, Blob, console: { error() {}, log() {} }, process: { env: { NODE_ENV: "production" } }, require: (key: string) => { assert.ok(key in modules, "Unexpected dependency: " + key); return modules[key]; } });
  return loaded.exports as T;
}

function transport(options: { open?: boolean; approved?: boolean; blocked?: boolean; uncertain?: boolean; attachment?: boolean } = {}) {
  const calls = { text: 0, template: 0, media: 0, built: 0, lookup: [] as string[], mapping: [] as unknown[], statuses: [] as string[] };
  const service = fixtureModule<{ sendDocumentWhatsapp: (input: unknown) => Promise<{ ok: boolean; reason?: string; uncertain?: boolean }> }>("lib/certificates/document-whatsapp.ts", {
    "server-only": {},
    "@/lib/prisma": { prisma: { donorCommunicationProfile: { findMany: async () => options.blocked ? [{ doNotContact: true }] : [] }, whatsappTemplate: { findFirst: async (query: { where: { name: string } }) => { calls.lookup.push(query.where.name); return options.approved ? { id: "template", name: query.where.name } : null; } } } },
    "./phone": { normalizeDocumentPhone },
    "@/lib/communication/delivery-log-service": { createDeliveryRecord: async () => ({ ok: true, data: { id: "archive" } }), markDeliveryStatus: async (_id: string, status: string) => { calls.statuses.push(status); return { ok: true }; } },
    "@/lib/communication/conversation-service": { conversationId: () => "conversation" },
    "@/lib/communication/conversation-reply-service": { replyWindowFor: async () => ({ open: options.open === true }) },
    "@/lib/communication/phone": { phoneMatchVariants: (p: string) => [p] },
    "@/lib/communication/campaign-audience-accounting": { isWhatsappExplicitlyUnsubscribed: () => false },
    "@/lib/communication/automatic-message-dispatcher": { resolveMetaTemplateMapping: async (...args: unknown[]) => { calls.mapping.push(args); const candidate = args[0] as { name: string }; return { name: candidate.name, language: "tr", componentsSchema: [] }; } },
    "@/lib/communication/providers/meta-whatsapp/parameters": { buildMetaComponents: () => { calls.built++; return { ok: true, components: [] }; } },
    "@/lib/communication/providers/meta-whatsapp/messages": {
      sendTextMessage: async () => { calls.text++; return { ok: true, providerMessageId: "text-accepted" }; },
      sendTemplateMessage: async () => { calls.template++; return options.uncertain ? { ok: false, reason: "META_WHATSAPP_REQUEST_FAILED" } : { ok: true, providerMessageId: "template-accepted" }; },
    },
    "@/lib/communication/providers/meta-whatsapp/client": { getMetaConfig: async () => ({ token: "fixture" }) },
    "@/lib/communication/providers/meta-whatsapp/media-messages": { uploadMessageMedia: async () => ({ ok: true, id: "media" }), sendMediaMessage: async () => { calls.media++; return { ok: true, providerMessageId: "media-accepted" }; } },
  });
  const send = () => service.sendDocumentWhatsapp({ phone: "+905550000001", name: "Recipient", locale: "tr", body: "Document", itemId: "doc", values: {}, sender: { id: "default", phoneNumberId: "phone", businessAccountId: "waba-default" }, templateName: "yc_document_delivery_v1", attachment: options.attachment ? { pdf: Buffer.from("%PDF"), filename: "d.pdf" } : undefined });
  return { calls, send };
}

test("document WhatsApp uses free text only inside the actual recipient/sender service window", async () => {
  const f = transport({ open: true }); assert.equal((await f.send()).ok, true);
  assert.equal(f.calls.text, 1); assert.equal(f.calls.template, 0); assert.deepEqual(f.calls.statuses, ["SENT"]);
});
test("inside the window the PDF goes as a document message", async () => {
  const f = transport({ open: true, attachment: true }); assert.equal((await f.send()).ok, true);
  assert.equal(f.calls.media, 1); assert.equal(f.calls.text, 0);
});
test("a new recipient without an approved document template is skipped before any provider request", async () => {
  const f = transport(); assert.equal((await f.send()).reason, "DOCUMENT_TEMPLATE_APPROVAL_REQUIRED");
  assert.equal(f.calls.text + f.calls.template, 0); assert.deepEqual(f.calls.statuses, ["SKIPPED"]);
});
test("the document template must be approved in the exact language on the default WABA", async () => {
  const f = transport({ approved: true }); assert.equal((await f.send()).ok, true);
  assert.equal(f.calls.template, 1); assert.equal(f.calls.text, 0); assert.equal(f.calls.built, 1);
  assert.deepEqual(f.calls.lookup, ["yc_document_delivery_v1"]);
  assert.deepEqual(JSON.parse(JSON.stringify(f.calls.mapping[0])).slice(1), ["tr", "waba-default", { exactLanguage: true }]);
});
test("recipients with an explicit communication block are not contacted", async () => {
  const f = transport({ blocked: true, open: true }); assert.equal((await f.send()).reason, "RECIPIENT_UNSUBSCRIBED");
  assert.equal(f.calls.text + f.calls.template, 0);
});
test("lost Meta outcomes are distinguished from definite rejection", async () => {
  const f = transport({ approved: true, uncertain: true }); assert.equal((await f.send()).uncertain, true);
});
test("phone normalization accepts international and Arabic-Indic digits, refuses national numbers", () => {
  assert.equal(normalizeDocumentPhone("00905321234567"), "+905321234567");
  assert.equal(normalizeDocumentPhone("+٩٠٥٣٢١٢٣٤٥٦٧"), "+905321234567");
  assert.equal(normalizeDocumentPhone("05321234567"), null);
});
test.skip("an approved legacy gift language remains usable while its successor awaits approval", () => {
  // Minber's gift-donation templates (#320) are not ported; documents use one named template.
});
