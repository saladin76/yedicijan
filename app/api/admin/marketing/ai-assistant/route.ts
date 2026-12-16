import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/options";
import { requireAdminOrDashboardPermission } from "@/lib/dashboard/api-auth";
import { prisma } from "@/lib/prisma";
import { auditActorFromDashboardSession, writeAuditLog } from "@/lib/audit-log";
import { applySecretField, maskSecret, MarketingSecretError, readStoredSecret } from "@/lib/marketing/secrets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AI_NAME = "AI Assistant";

const schema = z.object({
  provider: z.string().trim().min(1).max(120),
  model: z.string().trim().min(1).max(160),
  keyValue: z.string().optional(),
  baseUrl: z.string().trim().max(500).optional().nullable(),
  assistantId: z.string().trim().max(200).optional().nullable(),
  dailyBudgetLimit: z.string().trim().max(80).optional().nullable(),
  enabled: z.boolean().optional(),
});

/** Masked preview of a stored key. Decrypts server-side only to mask it; never returns the raw key. */
function keyPreviewFor(stored: string | null | undefined): string | null {
  if (!stored) return null;
  try {
    return maskSecret(readStoredSecret(stored));
  } catch {
    return "•••";
  }
}

function secureStorageUnavailable() {
  return jsonNoStore({ error: "Secret storage is not configured (MARKETING_SECRET_KEY)" }, { status: 503 });
}

function jsonNoStore(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Cache-Control", "no-store");
  return NextResponse.json(body, { ...init, headers });
}

export async function GET() {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "ads");
  if (denied) return denied;

  const row = await prisma.marketingPlatformConnection.findFirst({
    where: { platform: "CUSTOM", category: "CUSTOM", name: AI_NAME },
    orderBy: { updatedAt: "desc" },
  });

  return jsonNoStore({
    ok: true,
    settings: row ? {
      id: row.id,
      provider: row.accountName ?? "",
      model: row.accountId ?? "",
      keyPreview: keyPreviewFor(row.accessToken),
      hasKey: Boolean(row.accessToken),
      baseUrl: row.businessId ?? "",
      assistantId: row.managerAccountId ?? "",
      dailyBudgetLimit: row.defaultCurrency ?? "",
      enabled: row.enabled,
      status: row.status,
      updatedAt: row.updatedAt,
    } : null,
  });
}

export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  const denied = requireAdminOrDashboardPermission(session, "ads");
  if (denied) return denied;

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return jsonNoStore({ error: "Invalid payload", issues: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const actor = auditActorFromDashboardSession(session!);
  const existing = await prisma.marketingPlatformConnection.findFirst({
    where: { platform: "CUSTOM", category: "CUSTOM", name: AI_NAME },
    orderBy: { updatedAt: "desc" },
  });

  // The key is encrypted via applySecretField. An empty or masked keyValue keeps the stored key.
  const keyPatch: Record<string, unknown> = {};
  try {
    applySecretField(keyPatch, "accessToken", d.keyValue);
  } catch (error) {
    // Fail closed: never store the key in plaintext when encryption is unavailable.
    if (error instanceof MarketingSecretError) return secureStorageUnavailable();
    throw error;
  }
  const hasKey = "accessToken" in keyPatch ? Boolean(keyPatch.accessToken) : Boolean(existing?.accessToken);

  const data = {
    category: "CUSTOM",
    platform: "CUSTOM",
    name: AI_NAME,
    accountName: d.provider,
    accountId: d.model,
    businessId: d.baseUrl || null,
    managerAccountId: d.assistantId || null,
    defaultCurrency: d.dailyBudgetLimit || null,
    ...keyPatch,
    status: d.provider && d.model && hasKey ? "ACTIVE" : "MISSING_CONFIG",
    enabled: d.enabled ?? true,
    supportedLocales: [],
    supportedCountries: [],
    notes: "AI Assistant API settings used by Marketing Operating System.",
    updatedBy: actor.actorId,
  };

  const saved = existing
    ? await prisma.marketingPlatformConnection.update({ where: { id: existing.id }, data })
    : await prisma.marketingPlatformConnection.create({ data });

  await writeAuditLog({
    ...actor,
    action: "AI_ASSISTANT_SETTINGS_SAVED",
    messageAr: "تم حفظ إعدادات AI Assistant",
    entityType: "MarketingPlatformConnection",
    entityId: saved.id,
    metadata: { provider: saved.accountName, model: saved.accountId, status: saved.status, hasKey: Boolean(saved.accessToken) },
    stream: "TEAM",
  });

  return jsonNoStore({ ok: true, settings: { id: saved.id, provider: saved.accountName, model: saved.accountId, keyPreview: keyPreviewFor(saved.accessToken), hasKey: Boolean(saved.accessToken), baseUrl: saved.businessId, assistantId: saved.managerAccountId, dailyBudgetLimit: saved.defaultCurrency, enabled: saved.enabled, status: saved.status } });
}
