import { buildNormalizedMessages, type MessageObject } from "./message-quality";

import msg_ar from "./messages/ar.json";
import msg_en from "./messages/en.json";
import msg_fr from "./messages/fr.json";
import msg_tr from "./messages/tr.json";
import msg_id from "./messages/id.json";
import msg_pt from "./messages/pt.json";
import msg_es from "./messages/es.json";
import msg_de from "./messages/de.json";

/**
 * The normalized message catalogue for Yedicihan's 8 public locales, with Minber al-Aqsa's API
 * (`messagesFor`, `pickNamespaces`) so ported server code (certificates, page SEO, editorial jobs) can read
 * Yedicihan's own texts. No language is added: this lists exactly the languages in `lib/locales.ts`.
 * Gaps are filled from English, as the public layout does.
 */
const raw: Record<string, MessageObject> = {
  ar: msg_ar as MessageObject, en: msg_en as MessageObject, fr: msg_fr as MessageObject, tr: msg_tr as MessageObject,
  id: msg_id as MessageObject, pt: msg_pt as MessageObject, es: msg_es as MessageObject, de: msg_de as MessageObject,
};

export const LOCALE_MESSAGES: Record<string, MessageObject> = buildNormalizedMessages(raw, "en");

export const DEFAULT_MESSAGE_LOCALE = "ar";

export function messagesFor(locale: string): MessageObject {
  return LOCALE_MESSAGES[locale] ?? LOCALE_MESSAGES[DEFAULT_MESSAGE_LOCALE];
}

/** Namespaces shared by every page of the public shell (Minber al-Aqsa API; Yedicihan's namespace names). */
export const SHELL_NAMESPACES = ["common", "navigation", "Navbar", "Footer"] as const;

export function pickNamespaces(locale: string, namespaces: readonly string[]): MessageObject {
  const all = messagesFor(locale);
  const out: MessageObject = {};
  for (const ns of namespaces) {
    if (all[ns] !== undefined) out[ns] = all[ns];
  }
  return out;
}
