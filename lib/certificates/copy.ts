import "server-only";

import { prisma } from "@/lib/prisma";
import { messagesFor } from "@/i18n/locale-messages";
import {
  resolveArtwork,
  resolveReceiptCopy,
  resolveReceiptOrg,
  resolveThanksCopy,
  sanitizeCopyOverrides,
  type CertificateArtwork,
  type CertificateCopyOverrides,
  type ReceiptCopy,
  type ReceiptOrgData,
  type ThanksCopy,
} from "./copy-defaults";

/**
 * The wording each document renders in a locale: Yedicihan's built-in text
 * (`./copy-texts.ts`) with the dashboard's overrides
 * (`GlobalSettings.certificateCopy`) laid over it.
 *
 * Read once per render. The settings row is tiny and the documents are
 * rendered a handful of times per donation, so there is nothing to cache.
 */

export async function loadCopyOverrides(): Promise<CertificateCopyOverrides> {
  try {
    const row = await prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" }, select: { certificateCopy: true } });
    return sanitizeCopyOverrides(row?.certificateCopy ?? null);
  } catch (error) {
    console.error("[certificates] copy overrides unavailable, using the built-in text:", error);
    return {};
  }
}

/** An optional `certificates` namespace in the site catalog (Yedicihan ships none; the built-in text applies). */
function certificatesNamespace(locale: string): Record<string, unknown> {
  const ns = messagesFor(locale).certificates;
  return ns && typeof ns === "object" ? (ns as Record<string, unknown>) : {};
}

export async function getThanksCopy(locale: string, overrides?: CertificateCopyOverrides): Promise<ThanksCopy> {
  const o = overrides ?? (await loadCopyOverrides());
  return resolveThanksCopy(certificatesNamespace(locale), o.thanks?.[locale], locale);
}

export async function getReceiptCopy(
  locale: string,
  overrides?: CertificateCopyOverrides
): Promise<{ copy: ReceiptCopy; org: ReceiptOrgData }> {
  const o = overrides ?? (await loadCopyOverrides());
  return {
    copy: resolveReceiptCopy(certificatesNamespace(locale), o.receipt?.[locale], locale),
    org: resolveReceiptOrg(o.receiptOrg),
  };
}

/** The optional seal / signature images; both empty until the owner supplies them. */
export async function getArtwork(overrides?: CertificateCopyOverrides): Promise<CertificateArtwork> {
  const o = overrides ?? (await loadCopyOverrides());
  return resolveArtwork(o.artwork);
}
