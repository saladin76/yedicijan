import "server-only";

import { prisma } from "@/lib/prisma";
import type { CommunicationPurposeId } from "./communication-runtime-types";

export type GlobalEmailSuppressionReason = "UNSUBSCRIBE" | "HARD_BOUNCE" | "COMPLAINT";
export type GlobalEmailSuppressionScope = "MARKETING" | "ALL";

function normalizeEmail(email: string | null | undefined): string {
  return String(email ?? "").trim().toLowerCase();
}

/** Severity order. A later event may only raise a row's severity, never lower it. */
const REASON_SEVERITY: Record<GlobalEmailSuppressionReason, number> = { UNSUBSCRIBE: 1, HARD_BOUNCE: 2, COMPLAINT: 3 };
const SCOPE_RANK: Record<GlobalEmailSuppressionScope, number> = { MARKETING: 1, ALL: 2 };

export function scopeForSuppressionReason(reason: GlobalEmailSuppressionReason): GlobalEmailSuppressionScope {
  return reason === "UNSUBSCRIBE" ? "MARKETING" : "ALL";
}

/**
 * Pure: decide whether an incoming suppression event changes an existing row.
 * Unknown stored values are treated as the most severe (fail closed).
 * Returns null when the existing row already stands (no write), otherwise the row to write.
 * Example: existing COMPLAINT/ALL + incoming UNSUBSCRIBE => null (scope stays ALL).
 */
export function escalateEmailSuppression(
  existing: { reason: string; scope: string } | null,
  incomingReason: GlobalEmailSuppressionReason,
): { reason: GlobalEmailSuppressionReason; scope: GlobalEmailSuppressionScope } | null {
  const incomingScope = scopeForSuppressionReason(incomingReason);
  if (!existing) return { reason: incomingReason, scope: incomingScope };
  const existingReasonSeverity = REASON_SEVERITY[existing.reason as GlobalEmailSuppressionReason] ?? Number.POSITIVE_INFINITY;
  const existingScopeRank = SCOPE_RANK[existing.scope as GlobalEmailSuppressionScope] ?? Number.POSITIVE_INFINITY;
  const incomingReasonSeverity = REASON_SEVERITY[incomingReason];
  const incomingScopeRank = SCOPE_RANK[incomingScope];
  if (incomingReasonSeverity <= existingReasonSeverity && incomingScopeRank <= existingScopeRank) return null;
  const keepExisting = existingReasonSeverity >= incomingReasonSeverity;
  const reason = keepExisting && Number.isFinite(existingReasonSeverity)
    ? (existing.reason as GlobalEmailSuppressionReason)
    : incomingReason;
  const scope = existingScopeRank >= incomingScopeRank && Number.isFinite(existingScopeRank)
    ? (existing.scope as GlobalEmailSuppressionScope)
    : incomingScope;
  return { reason, scope };
}

export async function recordEmailSuppression(input: {
  email: string;
  reason: GlobalEmailSuppressionReason;
  source?: string | null;
  userId?: string | null;
}): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false;
  const email = normalizeEmail(input.email);
  if (!email) return false;
  try {
    // Compare-and-set loop: the update only lands if the row still holds the values we read,
    // so a concurrent write cannot be undone by a stale read.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const existing = await prisma.emailSuppression.findFirst({
        where: { email },
        select: { id: true, reason: true, scope: true },
      });
      if (!existing) {
        const scope = scopeForSuppressionReason(input.reason);
        await prisma.emailSuppression.create({
          data: { email, reason: input.reason, scope, source: input.source ?? null, userId: input.userId ?? null },
        });
        return true;
      }
      const next = escalateEmailSuppression(existing, input.reason);
      if (!next) return true; // existing suppression is already at least this severe
      const result = await prisma.emailSuppression.updateMany({
        where: { id: existing.id, reason: existing.reason, scope: existing.scope },
        data: { reason: next.reason, scope: next.scope, source: input.source ?? null, userId: input.userId ?? null },
      });
      if (result.count === 1) return true;
    }
    console.error("recordEmailSuppression: row kept changing; suppression not recorded");
    return false;
  } catch (error) {
    console.error("recordEmailSuppression failed", error);
    return false;
  }
}

export type EmailSuppressionDecision =
  | { allowed: true }
  | { allowed: false; reason: GlobalEmailSuppressionReason; scope: GlobalEmailSuppressionScope };

export async function emailSuppressionDecision(
  emailInput: string | null | undefined,
  purpose: CommunicationPurposeId | string | null | undefined,
): Promise<EmailSuppressionDecision> {
  if (!process.env.DATABASE_URL) return { allowed: true };
  const email = normalizeEmail(emailInput);
  if (!email) return { allowed: true };
  try {
    const row = await prisma.emailSuppression.findFirst({ where: { email }, select: { reason: true, scope: true } });
    if (!row) return { allowed: true };
    const reason = row.reason as GlobalEmailSuppressionReason;
    const scope = row.scope as GlobalEmailSuppressionScope;
    if (scope === "ALL") return { allowed: false, reason, scope };
    if (String(purpose ?? "").toUpperCase() === "MARKETING") return { allowed: false, reason, scope };
    return { allowed: true };
  } catch (error) {
    console.error("emailSuppressionDecision failed", error);
    return String(purpose ?? "").toUpperCase() === "MARKETING"
      ? { allowed: false, reason: "UNSUBSCRIBE", scope: "MARKETING" }
      : { allowed: true };
  }
}
