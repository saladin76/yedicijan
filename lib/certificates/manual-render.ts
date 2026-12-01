import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { localeDirection, type SupportedLocale } from "../locales";
import { getArtwork, getReceiptCopy, getThanksCopy, loadCopyOverrides } from "./copy";
import { certificateTexts } from "./copy-texts";
import { documentDate, type ThanksDocument, type ReceiptDocument } from "./documents";
import { renderReceiptHtml, renderThanksHtml } from "./render";
import { receiptMoney } from "../templates/receipt-localization";
import { htmlToPdf } from "./pdf";
import { MANUAL_DOCUMENT_TEXT } from "./manual-copy";
import type { ManualCertificateInput } from "./manual-input";

/**
 * Manually issued documents (ported from Minber al-Aqsa, without the waqf
 * certificate): building the document, signing the preview the operator saw,
 * the scoped download token, and rendering.
 */
export type ManualDocument = ThanksDocument | ReceiptDocument;
export type ManualPreview = { document: ManualDocument; expiresAt: number; signature: string };
export function signManualPreview(input: ManualCertificateInput, document: ManualDocument): ManualPreview {
  const expiresAt = Date.now() + 1_800_000;
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("DOCUMENT_SIGNING_NOT_CONFIGURED");
  const signature = createHmac("sha256", secret).update(`manual-preview:${expiresAt}:${JSON.stringify(input)}:${JSON.stringify(document)}`).digest("hex");
  return { document, expiresAt, signature };
}
export function verifyManualPreview(input: ManualCertificateInput, value: unknown): value is ManualPreview {
  if (!value || typeof value !== "object" || !process.env.NEXTAUTH_SECRET) return false;
  const preview = value as ManualPreview;
  if (typeof preview.signature !== "string" || !preview.document || typeof preview.document !== "object" || !Number.isFinite(preview.expiresAt) || preview.expiresAt < Date.now() || preview.expiresAt > Date.now() + 1_800_000 || !/^[a-f0-9]{64}$/.test(preview.signature)) return false;
  const expected = createHmac("sha256", process.env.NEXTAUTH_SECRET).update(`manual-preview:${preview.expiresAt}:${JSON.stringify(input)}:${JSON.stringify(preview.document)}`).digest("hex");
  return timingSafeEqual(Buffer.from(expected), Buffer.from(preview.signature));
}
export function issuedDocumentToken(id: string): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("DOCUMENT_SIGNING_NOT_CONFIGURED");
  return createHmac("sha256", secret).update(`manual-certificate:${id}`).digest("hex");
}
export function issuedDocumentTokenMatches(id: string, token: string | null): boolean {
  if (!token || !/^[a-f0-9]{64}$/.test(token) || !process.env.NEXTAUTH_SECRET) return false;
  return timingSafeEqual(Buffer.from(issuedDocumentToken(id)), Buffer.from(token));
}
export async function buildManualDocument(input: ManualCertificateInput, id: string, serial: string): Promise<ManualDocument> {
  const locale = input.locale as SupportedLocale, dir = localeDirection(locale);
  const date = documentDate(new Date(`${input.issueDate}T12:00:00Z`), locale);
  const overrides = await loadCopyOverrides();
  const artwork = await getArtwork(overrides);
  if (input.kind === "THANKS") {
    const copy = await getThanksCopy(locale, overrides);
    return { kind: "thanks", certificateId: id, donationId: "", serial, issuedDate: date, donorName: input.recipientName || input.donorName, copy: { ...copy, body: [copy.body, input.projectTitle, input.amount > 0 ? receiptMoney(input.amount, input.currency, locale) : "", input.note].filter(Boolean).join("\n") }, artwork, locale, dir };
  }
  const { copy, org } = await getReceiptCopy(locale, overrides);
  const labels = certificateTexts(locale).labels;
  const method = input.paymentMethod === "CASH" ? MANUAL_DOCUMENT_TEXT[locale][4] : input.paymentMethod === "BANK_TRANSFER" ? labels.methodBankTransfer : labels.methodCard;
  return { kind: "receipt", donationId: "", receiptNo: serial, verifyCode: id.slice(-8).toUpperCase(), issueDate: date, payMethod: method, payStatus: copy.statusPaid, donorName: input.donorName, donorContact: [input.email, input.phone].filter(Boolean).join(" · "), lines: [{ title: input.projectTitle, kind: copy.kindDonation, amount: receiptMoney(input.amount, input.currency, locale) }], totalAmount: receiptMoney(input.amount, input.currency, locale), copy: { ...copy, docTitle: `${copy.docTitle} · ${MANUAL_DOCUMENT_TEXT[locale][3]}` }, org, artwork, copyOf: "1 / 1", pairNote: input.note, locale, dir };
}
export function manualDocumentTitle(document: ManualDocument): string {
  return document.kind === "thanks" ? document.copy.title : document.copy.docTitle;
}
export function manualDocumentHtml(document: ManualDocument, origin: string): Promise<string> {
  return document.kind === "thanks" ? renderThanksHtml(document, origin) : renderReceiptHtml([document], origin);
}
export async function manualDocumentPdf(document: ManualDocument, origin: string) {
  return { pdf: await htmlToPdf(await manualDocumentHtml(document, origin), { landscape: document.kind !== "receipt", marginMm: document.kind === "receipt" ? 8 : 0 }), filename: `${document.kind}-${document.kind === "receipt" ? document.receiptNo : document.serial}.pdf` };
}
