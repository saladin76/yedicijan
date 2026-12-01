import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { userHasDashboardPermission } from "@/lib/dashboard/permissions";
import { donationAccess as yedicihanDonationAccess } from "@/lib/donations/donation-access";
import { getServerBaseUrl } from "@/lib/server-base-url";
import { DonationNotConfirmedError, DonationNotFoundError, issueDonationDocuments, type IssuedDocuments } from "./issue";
import { PdfRendererUnavailableError } from "./pdf";
import { certificateTexts } from "./copy-texts";

/**
 * What the PDF endpoints share: who may fetch a donation's documents, how the
 * documents are fetched, how a PDF goes back, and the localized filename.
 */

/**
 * Whether the current requester may read documents belonging to donation
 * `donationId`.
 *
 * Yedicihan's own rule (`lib/donations/donation-access.ts`, the same as
 * GET /api/donations/[id]): a guest holds the unguessable donation id; a
 * signed-in user must own the donation or have revenue / donation-edit
 * permission. Minber al-Aqsa's separate donation access tokens are minted at
 * checkout (payment code), which Yedicihan does not do, so a presented token
 * is accepted for signature compatibility and not required.
 */
export async function authorizeDonationAccess(donationId: string, request: NextRequest, pathToken?: string | null): Promise<NextResponse | null> {
  void request;
  void pathToken;
  const access = await donationAccess(donationId);
  return access.allowed ? null : NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

/** The same rule, plus whether the viewer is staff with the revenue permission. */
export async function donationAccess(donationId: string, presentedToken?: string | null): Promise<{ allowed: boolean; admin: boolean }> {
  void presentedToken;
  const { allowed } = await yedicihanDonationAccess(donationId);
  if (!allowed) return { allowed: false, admin: false };
  const session = await getServerSession(authOptions);
  return { allowed: true, admin: Boolean(session?.user && userHasDashboardPermission(session.user, "revenue")) };
}

/** Issue-or-fetch the donation's documents, or the HTTP error explaining why not. */
export async function documentsOrError(donationId: string): Promise<IssuedDocuments | NextResponse> {
  try {
    return await issueDonationDocuments(donationId);
  } catch (error) {
    if (error instanceof DonationNotFoundError) return NextResponse.json({ error: "Donation not found" }, { status: 404 });
    if (error instanceof DonationNotConfirmedError) return NextResponse.json({ error: "Payment not confirmed yet" }, { status: 409 });
    throw error;
  }
}

export function isErrorResponse(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}

/** Map a rendering failure to a response; anything else is rethrown. */
export function pdfErrorResponse(error: unknown): NextResponse {
  if (error instanceof PdfRendererUnavailableError) {
    console.error("[certificates]", error.message);
    return NextResponse.json({ error: "PDF rendering is not available on this server" }, { status: 503 });
  }
  throw error;
}

/** `Content-Disposition` with the UTF-8 filename and an ASCII fallback. */
export function pdfResponse(pdf: Buffer, filename: string, inline = false): NextResponse {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "").replace(/["\\]/g, "").trim() || "document.pdf";
  const disposition = `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": disposition,
      "Cache-Control": "private, no-store",
    },
  });
}

/** Origin the headless browser fetches the logo (and optional artwork) from. */
export async function assetBaseUrl(): Promise<string> {
  return getServerBaseUrl();
}

/** Localized filenames, in the donor's language. */
export const documentFilename = {
  thanks: (locale: string, serial: string) => `${certificateTexts(locale).labels.thanksFile} ${serial}.pdf`,
  receipt: (locale: string, receiptNo: string) => `${certificateTexts(locale).labels.receiptFile} ${receiptNo}.pdf`,
};
