import "server-only";

import { prisma } from "@/lib/prisma";
import { localeDirection, isValidLocale } from "@/lib/locales";
import { formatMoney } from "@/lib/minbar/money";
import { pickTranslation, translationLocaleWhere } from "@/lib/i18n/translation-fallback";
import type { ReceiptLine } from "@/components/minbar/certificates/ReceiptSheet";
import { getArtwork, getReceiptCopy, getThanksCopy, loadCopyOverrides } from "./copy";
import type { CertificateArtwork, ReceiptCopy, ReceiptOrgData, ThanksCopy } from "./copy-defaults";
import { certificateTexts } from "./copy-texts";
import type { IssuedDocuments } from "./issue";
import { documentDate } from "./date";

/**
 * From the persisted records to the props each sheet renders: the one place
 * the documents read their data. The PDF endpoints, the dashboard previews and
 * the e-mail attachments all come through here, so what a donor sees is what
 * the PDF says.
 *
 * Nothing here recomputes a serial: the numbers come from the records
 * `lib/certificates/issue.ts` wrote. (Minber al-Aqsa's waqf certificate and
 * Qur'anic verses are not ported.)
 */

export interface ThanksDocument {
  kind: "thanks";
  certificateId: string;
  donationId: string;
  serial: string;
  issuedDate?: string;
  donorName: string;
  copy: ThanksCopy;
  /** Optional seal / signature images (empty by default). */
  artwork?: CertificateArtwork;
  locale: string;
  dir: "rtl" | "ltr";
}

export interface ReceiptDocument {
  kind: "receipt";
  donationId: string;
  receiptNo: string;
  verifyCode: string;
  issueDate: string;
  payMethod: string;
  payStatus: string;
  donorName: string;
  donorContact: string;
  lines: ReceiptLine[];
  totalAmount: string;
  copy: ReceiptCopy;
  org: ReceiptOrgData;
  artwork?: CertificateArtwork;
  copyOf: string;
  pairNote: string;
  locale: string;
  dir: "rtl" | "ltr";
}

/** Numeric date with Latin digits in every locale: a number on a document, not prose. */
export { documentDate } from "./date";

export function money(amount: number, currency: string, locale: string): string {
  try {
    return formatMoney(amount, currency, locale, { maximumFractionDigits: 2 });
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function buildThanksDocument(docs: IssuedDocuments, copy: ThanksCopy, locale = docs.locale, artwork?: CertificateArtwork): ThanksDocument {
  return {
    kind: "thanks",
    certificateId: docs.thanks.id,
    donationId: docs.donationId,
    serial: docs.thanks.serial,
    donorName: docs.thanks.donorName,
    copy,
    artwork,
    locale,
    dir: localeDirection(locale),
  };
}

export async function thanksDocumentFor(docs: IssuedDocuments): Promise<ThanksDocument> {
  const overrides = await loadCopyOverrides();
  return buildThanksDocument(docs, await getThanksCopy(docs.locale, overrides), docs.locale, await getArtwork(overrides));
}

/**
 * The receipt in one language.
 *
 * A receipt is issued in the donor's language and in Turkish (Yedicihan is a
 * Turkish association), as two pages of one PDF with the same number and code;
 * a Turkish donor gets the one page. `copyOf` and `pairNote` say which page
 * this is.
 */
export async function receiptDocumentFor(
  docs: IssuedDocuments,
  locale: string,
  page: { index: number; total: number }
): Promise<ReceiptDocument> {
  const lang = isValidLocale(locale) ? locale : docs.locale;
  const donation = await prisma.donation.findUnique({
    where: { id: docs.donationId },
    select: {
      amount: true,
      teamSupport: true,
      fees: true,
      totalAmount: true,
      currency: true,
      paymentMethod: true,
      provider: true,
      paidAt: true,
      createdAt: true,
      donor: { select: { name: true, email: true, phone: true } },
      items: {
        select: {
          amount: true,
          shareCount: true,
          campaign: { select: { title: true, translations: { where: translationLocaleWhere(lang), take: 2, select: { locale: true, title: true } } } },
        },
      },
      categoryItems: {
        select: {
          amount: true,
          category: { select: { name: true, translations: { where: translationLocaleWhere(lang), take: 2, select: { locale: true, name: true } } } },
        },
      },
    },
  });
  if (!donation) throw new Error(`donation ${docs.donationId} not found`);

  const overrides = await loadCopyOverrides();
  const { copy, org } = await getReceiptCopy(lang, overrides);
  const labels = certificateTexts(lang).labels;
  const currency = donation.currency;

  const lines: ReceiptLine[] = [];
  for (const item of donation.items) {
    const tr = pickTranslation(item.campaign.translations, lang);
    const title = tr?.title || item.campaign.title;
    lines.push({ title: item.shareCount ? `${title} × ${item.shareCount}` : title, kind: labels.kindProject, amount: money(item.amount, currency, lang) });
  }
  for (const item of donation.categoryItems) {
    const tr = pickTranslation(item.category.translations, lang);
    lines.push({ title: tr?.name || item.category.name, kind: labels.kindProject, amount: money(item.amount, currency, lang) });
  }
  if (donation.teamSupport > 0) lines.push({ title: labels.teamSupport, kind: labels.kindExtra, amount: money(donation.teamSupport, currency, lang) });
  if (donation.fees > 0) lines.push({ title: labels.fees, kind: labels.kindExtra, amount: money(donation.fees, currency, lang) });

  const method =
    donation.paymentMethod === "PAYPAL"
      ? labels.methodPaypal
      : donation.provider === "BANK_TRANSFER"
        ? labels.methodBankTransfer
        : labels.methodCard;

  const contact = [donation.donor?.email, donation.donor?.phone].filter((v): v is string => Boolean(v && v.trim())).join(" · ");
  const single = page.total === 1;

  return {
    kind: "receipt",
    donationId: docs.donationId,
    receiptNo: docs.receipt.receiptNo,
    verifyCode: docs.receipt.verifyCode,
    issueDate: documentDate(docs.receipt.issuedAt, lang),
    payMethod: method,
    payStatus: copy.statusPaid,
    donorName: donation.donor?.name?.trim() || "—",
    donorContact: contact || "—",
    lines,
    totalAmount: money(donation.totalAmount, currency, lang),
    copy,
    org,
    artwork: await getArtwork(overrides),
    copyOf: `${page.index} / ${page.total}`,
    /* The pairing note belongs on the donor-language page only; the Turkish
       page is that counterpart. */
    pairNote: single || lang === "tr" ? "" : copy.pairNote,
    locale: lang,
    dir: localeDirection(lang),
  };
}

/** The pages of a receipt: donor language, then Turkish unless it already is. */
export async function receiptPagesFor(docs: IssuedDocuments): Promise<ReceiptDocument[]> {
  const locales = docs.locale === "tr" ? ["tr"] : [docs.locale, "tr"];
  const pages: ReceiptDocument[] = [];
  for (const [i, locale] of locales.entries()) pages.push(await receiptDocumentFor(docs, locale, { index: i + 1, total: locales.length }));
  return pages;
}
