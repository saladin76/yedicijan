/**
 * The wording on the two documents, and where each line comes from.
 *
 * Every line a document prints is a named field here. Its default is
 * Yedicihan's built-in text (`./copy-texts.ts`, 8 site languages) and the
 * dashboard may override any field for any locale; `lib/certificates/copy.ts`
 * merges the two.
 *
 * Ported from Minber al-Aqsa without its waqf certificate (Yedicihan keeps its
 * own waqf) and without its locked Qur'anic verses and legal wording (Rule 1).
 * The organization's registration data on the receipt (`orgLegalName`,
 * `taxNo`, `orgAddress`, `orgContact`) is one set for every language, and the
 * optional seal / signature images are one set too: both are admin-only.
 *
 * This module is pure so the dashboard form can import the field lists.
 */

import type { SupportedLocale } from "../locales";
import { CERTIFICATE_TEXTS, certificateOrgName, certificateTexts } from "./copy-texts";

export type CertificateTemplateId = "thanks" | "receipt";

export interface ThanksCopy {
  title: string;
  nameLabel: string;
  body: string;
  /** The closing line under the body. */
  duaText: string;
  motto: string;
  orgName: string;
}

export interface ReceiptCopy {
  docTitle: string;
  docTitleLatin: string;
  taxLabel: string;
  receiptNoLabel: string;
  dateLabel: string;
  methodLabel: string;
  statusLabel: string;
  statusPaid: string;
  donorLabel: string;
  donorRefLabel: string;
  emptyTitle: string;
  emptyHint: string;
  colItem: string;
  colType: string;
  colAmount: string;
  kindDonation: string;
  totalLabel: string;
  wordsLabel: string;
  signatureLabel: string;
  accountantLabel: string;
  orgName: string;
  verifyLabel: string;
  legalNote: string;
  /** Printed on the donor-language copy of a bilingual receipt. */
  pairNote: string;
}

/** The registration data every receipt carries, Latin script, not per locale. */
export interface ReceiptOrgData {
  orgLegalName: string;
  taxNo: string;
  orgAddress: string;
  orgContact: string;
}

/**
 * Yedicihan's defaults. The tax number and registered address are left empty
 * until an admin enters them from the dashboard: they are never invented here.
 */
export const RECEIPT_ORG_DEFAULTS: ReceiptOrgData = {
  orgLegalName: "Yedicihan Uluslararası Yardımlaşma Derneği",
  taxNo: "",
  orgAddress: "",
  orgContact: "info@yedicihan.org",
};

/**
 * Optional seal and signature images, printed in a marked slot on both
 * documents. Empty by default: nothing is printed until the owner supplies
 * them (an https URL or a path on this site, e.g. `/certificates/seal.png`).
 */
export interface CertificateArtwork {
  sealUrl: string;
  signatureUrl: string;
}

export const CERTIFICATE_ARTWORK_DEFAULTS: CertificateArtwork = { sealUrl: "", signatureUrl: "" };

/** The shape stored in `GlobalSettings.certificateCopy`. */
export interface CertificateCopyOverrides {
  thanks?: Record<string, Partial<ThanksCopy>>;
  receipt?: Record<string, Partial<ReceiptCopy>>;
  receiptOrg?: Partial<ReceiptOrgData>;
  artwork?: Partial<CertificateArtwork>;
}

/**
 * Each editable field, with the key of its default and a dashboard label.
 * Order is the order the dashboard shows them.
 */
export const THANKS_FIELDS: ReadonlyArray<{ name: keyof ThanksCopy; i18nKey: string; label: string; multiline?: boolean }> = [
  { name: "title", i18nKey: "thanksTitle", label: "عنوان الشهادة" },
  { name: "nameLabel", i18nKey: "nameLabel", label: "عبارة تقديم الاسم" },
  { name: "body", i18nKey: "thanksBody", label: "نص الشهادة", multiline: true },
  { name: "duaText", i18nKey: "duaText", label: "العبارة الختامية", multiline: true },
  { name: "motto", i18nKey: "motto", label: "الشعار" },
  { name: "orgName", i18nKey: "orgName", label: "اسم المؤسسة" },
];

export const RECEIPT_FIELDS: ReadonlyArray<{ name: keyof ReceiptCopy; i18nKey: string | null; label: string; multiline?: boolean }> = [
  { name: "docTitle", i18nKey: "rcpDocTitle", label: "عنوان المستند" },
  { name: "docTitleLatin", i18nKey: null, label: "العنوان اللاتيني" },
  { name: "legalNote", i18nKey: "rcpLegalNote", label: "الملاحظة أسفل الإيصال", multiline: true },
  { name: "pairNote", i18nKey: null, label: "ملاحظة النسخة التركية المرافقة" },
  { name: "signatureLabel", i18nKey: "directorLabel", label: "تسمية التوقيع" },
  { name: "accountantLabel", i18nKey: "rcpAccountantLabel", label: "تسمية المستلم" },
  { name: "orgName", i18nKey: "orgName", label: "اسم المؤسسة" },
  { name: "taxLabel", i18nKey: "rcpTaxLabel", label: "تسمية الرقم الضريبي" },
  { name: "receiptNoLabel", i18nKey: "rcpNoLabel", label: "تسمية رقم الإيصال" },
  { name: "dateLabel", i18nKey: "rcpDateLabel", label: "تسمية تاريخ الإصدار" },
  { name: "methodLabel", i18nKey: "rcpMethodLabel", label: "تسمية طريقة الدفع" },
  { name: "statusLabel", i18nKey: "rcpStatusLabel", label: "تسمية حالة العملية" },
  { name: "statusPaid", i18nKey: "rcpStatusPaid", label: "حالة «مدفوع»" },
  { name: "donorLabel", i18nKey: "rcpDonorLabel", label: "تسمية المتبرع" },
  { name: "donorRefLabel", i18nKey: "rcpDonorRefLabel", label: "تسمية بيانات التواصل" },
  { name: "colItem", i18nKey: "rcpColItem", label: "عمود البند" },
  { name: "colType", i18nKey: "rcpColType", label: "عمود النوع" },
  { name: "colAmount", i18nKey: "rcpColAmount", label: "عمود المبلغ" },
  { name: "kindDonation", i18nKey: "rcpKindDonation", label: "نوع البند الافتراضي" },
  { name: "totalLabel", i18nKey: "rcpTotalLabel", label: "تسمية الإجمالي" },
  { name: "wordsLabel", i18nKey: "rcpWordsLabel", label: "كلمة «فقط» قبل المبلغ كتابةً" },
  { name: "verifyLabel", i18nKey: "rcpVerifyLabel", label: "تسمية رمز التحقق" },
  { name: "emptyTitle", i18nKey: "rcpEmptyTitle", label: "عنوان الإيصال الخالي" },
  { name: "emptyHint", i18nKey: "rcpEmptyHint", label: "توضيح الإيصال الخالي" },
];

/** Defaults that are not per-language text. */
export const RECEIPT_LITERAL_DEFAULTS: Pick<ReceiptCopy, "docTitleLatin" | "pairNote"> = {
  docTitleLatin: "BAĞIŞ MAKBUZU / DONATION RECEIPT", // stored in capitals: Turkish casing would render DONATİON RECEİPT
  pairNote: CERTIFICATE_TEXTS.tr.receipt.pairNote,
};

/** The paired Turkish page stays separate; its note belongs to the language of the donor's page. */
export const RECEIPT_PAIR_NOTES: Record<SupportedLocale, string> = Object.fromEntries(
  (Object.keys(CERTIFICATE_TEXTS) as SupportedLocale[]).map((locale) => [locale, CERTIFICATE_TEXTS[locale].receipt.pairNote])
) as Record<SupportedLocale, string>;

/**
 * The built-in default of each field for one locale, keyed by field name. The
 * dashboard shows these as placeholders (`GET /api/certificates/copy`).
 */
export function defaultThanksCopy(locale: string): ThanksCopy {
  const t = certificateTexts(locale).thanks;
  return { ...t, orgName: certificateOrgName(locale) };
}

export function defaultReceiptCopy(locale: string): ReceiptCopy {
  const r = certificateTexts(locale).receipt;
  return { ...r, docTitleLatin: RECEIPT_LITERAL_DEFAULTS.docTitleLatin, orgName: certificateOrgName(locale) };
}

/**
 * Build a template's copy for one locale from the built-in defaults plus the
 * stored overrides. `messages` is accepted for Minber's signature (an i18n
 * namespace laid under the defaults) and may be empty.
 */
export function resolveThanksCopy(messages: Record<string, unknown>, overrides?: Partial<ThanksCopy>, locale = "ar"): ThanksCopy {
  const base = defaultThanksCopy(locale);
  const out = {} as ThanksCopy;
  for (const field of THANKS_FIELDS) {
    const override = overrides?.[field.name];
    const fromMessages = messages[field.i18nKey];
    out[field.name] = typeof override === "string" && override.trim()
      ? override
      : typeof fromMessages === "string" && fromMessages.trim() ? fromMessages : base[field.name];
  }
  return out;
}

export function resolveReceiptCopy(messages: Record<string, unknown>, overrides: Partial<ReceiptCopy> | undefined, locale: string): ReceiptCopy {
  const base = defaultReceiptCopy(locale);
  const out = {} as ReceiptCopy;
  for (const field of RECEIPT_FIELDS) {
    const override = overrides?.[field.name];
    // A form could persist the shared Turkish seed as an override in every
    // language. Correct only that exact seed; retain operator-written copy.
    const legacyPairNote = field.name === "pairNote" && locale !== "tr" && override?.trim() === RECEIPT_LITERAL_DEFAULTS.pairNote;
    if (typeof override === "string" && override.trim() && !legacyPairNote) {
      out[field.name] = override;
      continue;
    }
    if (field.name === "pairNote") {
      out[field.name] = RECEIPT_PAIR_NOTES[locale as SupportedLocale] ?? RECEIPT_PAIR_NOTES.ar;
      continue;
    }
    const fromMessages = field.i18nKey ? messages[field.i18nKey] : undefined;
    out[field.name] = typeof fromMessages === "string" && fromMessages.trim() ? fromMessages : base[field.name];
  }
  return out;
}

export function resolveReceiptOrg(overrides?: Partial<ReceiptOrgData>): ReceiptOrgData {
  const out = { ...RECEIPT_ORG_DEFAULTS };
  for (const key of Object.keys(out) as (keyof ReceiptOrgData)[]) {
    const override = overrides?.[key];
    if (typeof override === "string" && override.trim()) out[key] = override;
  }
  return out;
}

/** Only an https URL or a same-site path (no protocol-relative `//`, no `data:`/`javascript:`). */
export function isSafeArtworkUrl(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > 500 || /["'<>\s\\]/.test(v)) return false;
  if (/^\/(?!\/)/.test(v)) return true;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export function resolveArtwork(overrides?: Partial<CertificateArtwork>): CertificateArtwork {
  const out = { ...CERTIFICATE_ARTWORK_DEFAULTS };
  for (const key of Object.keys(out) as (keyof CertificateArtwork)[]) {
    const value = overrides?.[key];
    if (typeof value === "string" && isSafeArtworkUrl(value)) out[key] = value.trim();
  }
  return out;
}

/** An artwork path made absolute against the origin the PDF renderer fetches from. */
export function artworkSrc(url: string, assetBase = ""): string {
  if (!url) return "";
  return url.startsWith("/") ? `${assetBase}${url}` : url;
}

/** Keep only strings, only for known fields: the shape the API stores. */
export function sanitizeCopyOverrides(input: unknown): CertificateCopyOverrides {
  const out: CertificateCopyOverrides = {};
  if (!input || typeof input !== "object") return out;
  const raw = input as Record<string, unknown>;

  const pickLocales = <T extends string>(section: unknown, fields: readonly T[]): Record<string, Partial<Record<T, string>>> | undefined => {
    if (!section || typeof section !== "object") return undefined;
    const result: Record<string, Partial<Record<T, string>>> = {};
    for (const [locale, values] of Object.entries(section as Record<string, unknown>)) {
      if (!values || typeof values !== "object" || !/^[a-z]{2}$/.test(locale)) continue;
      const row: Partial<Record<T, string>> = {};
      for (const field of fields) {
        const value = (values as Record<string, unknown>)[field];
        if (typeof value === "string" && value.trim()) row[field] = value.trim();
      }
      if (Object.keys(row).length) result[locale] = row;
    }
    return Object.keys(result).length ? result : undefined;
  };

  const thanks = pickLocales(raw.thanks, THANKS_FIELDS.map((f) => f.name));
  const receipt = pickLocales(raw.receipt, RECEIPT_FIELDS.map((f) => f.name));
  if (thanks) out.thanks = thanks;
  if (receipt) out.receipt = receipt;

  if (raw.receiptOrg && typeof raw.receiptOrg === "object") {
    const org: Partial<ReceiptOrgData> = {};
    for (const key of Object.keys(RECEIPT_ORG_DEFAULTS) as (keyof ReceiptOrgData)[]) {
      const value = (raw.receiptOrg as Record<string, unknown>)[key];
      if (typeof value === "string" && value.trim()) org[key] = value.trim();
    }
    if (Object.keys(org).length) out.receiptOrg = org;
  }

  if (raw.artwork && typeof raw.artwork === "object") {
    const artwork: Partial<CertificateArtwork> = {};
    for (const key of Object.keys(CERTIFICATE_ARTWORK_DEFAULTS) as (keyof CertificateArtwork)[]) {
      const value = (raw.artwork as Record<string, unknown>)[key];
      if (typeof value === "string" && isSafeArtworkUrl(value)) artwork[key] = value.trim();
    }
    if (Object.keys(artwork).length) out.artwork = artwork;
  }
  return out;
}
