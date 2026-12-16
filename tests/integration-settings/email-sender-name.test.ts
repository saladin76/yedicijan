import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
// Ported from Minber al-Aqsa #262 with Yedicihan's own official name in its eight languages.
const src = fs.readFileSync("lib/communication/providers/email/client.ts", "utf8");
const start = src.indexOf("const INSTITUTION_SENDER_NAMES"), end = src.indexOf("export type EmailSendResult");
const js = ts.transpileModule(src.slice(start, end).replace("export function", "function") + "\nmodule.exports = { institutionSenderName };", { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const mod: { exports: { institutionSenderName: (l: string | null | undefined) => string | null } } = { exports: {} as never };
vm.runInNewContext(js, { module: mod });
const name = mod.exports.institutionSenderName;

test("the sender is the association's name in the message's language", () => {
  // The Arabic official name is the owner's content decision (content(ar), #30), used across the site.
  assert.equal(name("ar"), "الهيئة الدولية للإغاثة الإنسانية");
  assert.equal(name("tr"), "Yedicihan Uluslararası Yardımlaşma Derneği");
  assert.equal(name("en"), "Yedicihan International Solidarity Association");
  assert.equal(name("tr-TR"), "Yedicihan Uluslararası Yardımlaşma Derneği");
  for (const l of ["ar", "en", "fr", "tr", "id", "pt", "es", "de"]) assert.match(name(l) ?? "", /Yedicihan|الهيئة الدولية/, l);
  assert.equal(name("ru"), "Yedicihan International Solidarity Association", "other languages: English form");
  assert.doesNotMatch(src.slice(start, end), /Minb|منبر/);
});

test("no language keeps the configured sender; an explicit sender name always wins; every e-mail path passes the language", () => {
  assert.equal(name(null), null);
  assert.equal(name(""), null);
  // #268: marketing campaigns keep the configured sender name; the localized name is for automatic messages.
  // (Minber al-Aqsa's communication engine, ported to Yedicihan on 2026-11-29.)
  assert.match(src, /senderName: input\.senderName\?\.trim\(\) \|\| \(input\.purpose === "MARKETING" \? null : institutionSenderName\(input\.locale\)\),/);
  assert.match(fs.readFileSync("lib/communication/provider-router.ts", "utf8"), /purpose: input\.purpose,\s*locale: input\.locale,/);
  assert.match(fs.readFileSync("lib/communication/campaign-send-executor.ts", "utf8"), /purpose, locale: recipient\.locale, channelName: campaignName/);
  assert.match(fs.readFileSync("lib/communication/automatic-message-dispatcher.ts", "utf8"), /html: input\.renderedBody,\s*purpose: input\.purpose \?\? "TRANSACTIONAL",\s*locale: input\.locale,/);
  assert.match(fs.readFileSync("lib/communication/delivery-retry-service.ts", "utf8"), /html: renderedBody, locale: row\.locale, purpose: row\.purpose as never \}/);
});
