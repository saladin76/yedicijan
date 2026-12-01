import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { Prisma } from "@prisma/client";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { prisma } from "@/lib/prisma";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { queueAuditLog, auditActorFromDashboardSession } from "@/lib/audit-log";
import { SUPPORTED_LOCALES } from "@/lib/locales";
import {
  CERTIFICATE_ARTWORK_DEFAULTS,
  RECEIPT_ORG_DEFAULTS,
  defaultReceiptCopy,
  defaultThanksCopy,
  sanitizeCopyOverrides,
  type CertificateCopyOverrides,
} from "@/lib/certificates/copy-defaults";

/**
 * GET /api/certificates/copy: the dashboard's overrides of the certificate and
 *     receipt wording, with the built-in defaults every field falls back to,
 *     per locale. `siteContent`: the wording is site content, not a secret.
 * PUT /api/certificates/copy: replace the overrides. Empty strings clear a
 *     field back to its built-in text. The receipt's registration data and the
 *     optional seal / signature images are admin-only.
 */

function sortedEntries(o: object): [string, unknown][] {
  return Object.entries(o).sort(([a], [b]) => a.localeCompare(b));
}

async function getOrCreateSettings() {
  const existing = await prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" } });
  if (existing) return existing;
  return prisma.globalSettings.create({ data: {} });
}

/** The built-in text every field falls back to, per locale (Yedicihan's defaults, `lib/certificates/copy-texts.ts`). */
function defaultsFor(locale: string): Record<string, Record<string, string>> {
  return {
    thanks: { ...defaultThanksCopy(locale) },
    receipt: { ...defaultReceiptCopy(locale) },
  };
}

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAdminOrDashboardPermission(session, "siteContent");
    if (denied) return denied;

    const row = await prisma.globalSettings.findFirst({ orderBy: { createdAt: "asc" }, select: { certificateCopy: true, updatedAt: true } });
    const overrides = sanitizeCopyOverrides(row?.certificateCopy ?? null);
    const defaults = Object.fromEntries(SUPPORTED_LOCALES.map((locale) => [locale, defaultsFor(locale)]));
    return NextResponse.json({ overrides, defaults, orgDefaults: RECEIPT_ORG_DEFAULTS, artworkDefaults: CERTIFICATE_ARTWORK_DEFAULTS, updatedAt: row?.updatedAt ?? null });
  } catch (e) {
    console.error("GET /api/certificates/copy:", e);
    return NextResponse.json({ error: "Failed to read the certificate wording" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const denied = requireAdminOrDashboardPermission(session, "siteContent");
    if (denied) return denied;

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

    const overrides: CertificateCopyOverrides = sanitizeCopyOverrides(body.overrides ?? body);
    const existing = await getOrCreateSettings();

    // The certificate wording is site content. The receipt's legal identity 
    // legal name, tax number, registered address  is printed on an official
    // financial document, so only an admin may change it.
    const orgBefore = sanitizeCopyOverrides(existing.certificateCopy ?? null).receiptOrg ?? {};
    const orgAfter = overrides.receiptOrg ?? {};
    const orgChanged = JSON.stringify(sortedEntries(orgBefore)) !== JSON.stringify(sortedEntries(orgAfter));
    if (orgChanged && session?.user?.role !== "ADMIN") {
      return NextResponse.json(
        { error: "بيانات الإيصال الرسمية (الاسم القانوني، الرقم الضريبي، العنوان) لا يعدّلها إلا المدير." },
        { status: 403 }
      );
    }
    // The optional seal / signature images are part of the same identity: admin only.
    const artworkBefore = sanitizeCopyOverrides(existing.certificateCopy ?? null).artwork ?? {};
    const artworkAfter = overrides.artwork ?? {};
    const artworkChanged = JSON.stringify(sortedEntries(artworkBefore)) !== JSON.stringify(sortedEntries(artworkAfter));
    if (artworkChanged && session?.user?.role !== "ADMIN") {
      return NextResponse.json({ error: "صور الختم والتوقيع لا يعدّلها إلا المدير." }, { status: 403 });
    }
    const saved = await prisma.globalSettings.update({
      where: { id: existing.id },
      data: { certificateCopy: overrides as unknown as Prisma.InputJsonValue },
      select: { certificateCopy: true, updatedAt: true },
    });

    const actor = auditActorFromDashboardSession(session!);
    queueAuditLog({
      ...actor,
      action: "CERTIFICATE_COPY_UPDATE",
      messageAr: `${actor.actorName ?? "مسؤول"} عدّل نصوص الشهادات وإيصال التبرع`,
      entityType: "GlobalSettings",
      entityId: existing.id,
    });
    if (orgChanged) {
      queueAuditLog({
        ...actor,
        action: "RECEIPT_LEGAL_IDENTITY_UPDATE",
        messageAr: `${actor.actorName ?? "مسؤول"} عدّل بيانات الإيصال الرسمية (الاسم القانوني/الرقم الضريبي/العنوان)`,
        entityType: "GlobalSettings",
        entityId: existing.id,
        metadata: {
          before: { ...RECEIPT_ORG_DEFAULTS, ...orgBefore },
          after: { ...RECEIPT_ORG_DEFAULTS, ...orgAfter },
        },
      });
    }
    if (artworkChanged) {
      queueAuditLog({
        ...actor,
        action: "CERTIFICATE_ARTWORK_UPDATE",
        messageAr: `${actor.actorName ?? "مسؤول"} عدّل صور الختم والتوقيع على الشهادات والإيصالات`,
        entityType: "GlobalSettings",
        entityId: existing.id,
        metadata: { before: artworkBefore, after: artworkAfter },
      });
    }

    return NextResponse.json({ overrides: sanitizeCopyOverrides(saved.certificateCopy), updatedAt: saved.updatedAt });
  } catch (e) {
    console.error("PUT /api/certificates/copy:", e);
    return NextResponse.json({ error: "Failed to save the certificate wording" }, { status: 500 });
  }
}
