import { createHash } from "node:crypto";
import { SUPPORTED_LOCALES, type SupportedLocale } from "../locales";
import { RECEIPT_BRANDS } from "../templates/receipt-localization";
import { whatsappUnsubscribeCopy } from "./whatsapp-template-unsubscribe";

// An unsolicited greeting is submitted as MARKETING, never disguised as a
// transactional receipt. Every language has its own body, brand and stop control.
// Yedicihan: its own neutral wording in its 8 site languages (Minber al-Aqsa's approved greeting is not ported).
const GREETINGS: Record<SupportedLocale, string> = {
  ar: "السلام عليكم {{user.name}}،\n\nأهلًا وسهلًا بك. يسعدنا التواصل معك والإجابة عن استفساراتك حول مشاريعنا الإغاثية والإنسانية.\n\nكيف يمكننا مساعدتك اليوم؟ رد على هذه الرسالة وسيتابع معك فريقنا.",
  en: "Hello {{user.name}},\n\nWe’re happy to hear from you and answer your questions about our relief and humanitarian projects.\n\nHow can we help you today? Reply to this message and our team will assist you.",
  fr: "Bonjour {{user.name}},\n\nNous sommes heureux d’échanger avec vous et de répondre à vos questions sur nos projets humanitaires et de secours.\n\nComment pouvons-nous vous aider aujourd’hui ? Répondez à ce message et notre équipe vous accompagnera.",
  tr: "Merhaba {{user.name}},\n\nSizinle iletişim kurmaktan ve yardım ve insani projelerimiz hakkındaki sorularınızı yanıtlamaktan memnuniyet duyarız.\n\nBugün size nasıl yardımcı olabiliriz? Bu mesajı yanıtlayın; ekibimiz sizinle ilgilenecektir.",
  id: "Halo {{user.name}},\n\nKami senang dapat menjawab pertanyaan Anda tentang program bantuan dan kemanusiaan kami.\n\nApa yang dapat kami bantu hari ini? Balas pesan ini dan tim kami akan membantu Anda.",
  pt: "Olá {{user.name}},\n\nTemos todo o gosto em responder às suas perguntas sobre os nossos projetos humanitários e de ajuda.\n\nComo podemos ajudar hoje? Responda a esta mensagem e a nossa equipa irá prestar-lhe apoio.",
  es: "Hola {{user.name}}:\n\nNos alegra poder atenderte y responder a tus preguntas sobre nuestros proyectos humanitarios y de ayuda.\n\n¿Cómo podemos ayudarte hoy? Responde a este mensaje y nuestro equipo te atenderá.",
  de: "Guten Tag {{user.name}},\n\nGerne beantworten wir Ihre Fragen zu unseren Hilfs- und humanitären Projekten.\n\nWie können wir Ihnen heute helfen? Antworten Sie auf diese Nachricht, und unser Team kümmert sich um Ihr Anliegen.",
};

export function greetingTemplateDraft() {
  const translations = Object.fromEntries(SUPPORTED_LOCALES.map(locale => {
    const copy = whatsappUnsubscribeCopy(locale);
    return [locale, { body: `${GREETINGS[locale]}\n\n${RECEIPT_BRANDS[locale]}`, footerText: copy.footer, buttons: [{ type: "QUICK_REPLY", text: copy.button }] }];
  })) as Record<SupportedLocale, { body: string; footerText: string; buttons: { type: string; text: string }[] }>;
  const hash = createHash("sha256").update(JSON.stringify(translations)).digest("hex").slice(0, 12);
  return { name: `yedicihan_greeting_${hash}`, ...translations.ar, translations };
}

export function greetingTemplateMatches(existing: { body: string; footerText?: string | null; buttons?: unknown; translations: unknown }) {
  const draft = greetingTemplateDraft();
  const translations = existing.translations && typeof existing.translations === "object" ? existing.translations as Record<string, unknown> : {};
  const rootButtons = existing.buttons as Array<{ type?: string; text?: string }> | null;
  return existing.body === draft.body && existing.footerText === draft.footerText && Array.isArray(rootButtons) && rootButtons.length === 1 && rootButtons[0].type === draft.buttons[0].type && rootButtons[0].text === draft.buttons[0].text && SUPPORTED_LOCALES.every(locale => {
    const value = translations[locale] as { body?: string; footerText?: string; buttons?: Array<{ type?: string; text?: string }> } | undefined;
    const expected = draft.translations[locale];
    return value?.body === expected.body && value.footerText === expected.footerText && value.buttons?.length === 1 && value.buttons[0].type === expected.buttons[0].type && value.buttons[0].text === expected.buttons[0].text;
  });
}
