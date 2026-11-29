import type { Prisma } from "@prisma/client";

/**
 * Minber al-Aqsa's recurring-donor audience filters, adapted for Yedicihan, which has no recurring
 * donations (removed 2026-11-21). "One-time donors" still works; a "recurring donors" filter matches
 * nobody and an "exclude recurring" filter changes nothing. No recurring schedule code is ported.
 */
export type RecurringFrequency = "MONTHLY" | "DAILY" | "FRIDAY" | "WEEKLY";
const FREQUENCIES: readonly RecurringFrequency[] = ["MONTHLY", "DAILY", "FRIDAY", "WEEKLY"];
const isRecurringFrequency = (value: unknown): value is RecurringFrequency =>
  typeof value === "string" && (FREQUENCIES as readonly string[]).includes(value);

export type RecurringAudienceFilters = { recurringOnly?: boolean; oneTimeOnly?: boolean; recurringFrequencies?: string[]; excludeRecurringFrequencies?: string[] };
export const cleanAudienceFrequencies = (values: unknown): RecurringFrequency[] => Array.isArray(values) ? [...new Set(values.filter(isRecurringFrequency))] : [];
export function recurringAudienceWhere(filters: RecurringAudienceFilters): Prisma.UserWhereInput[] {
  const clauses: Prisma.UserWhereInput[] = [];
  const paidOneTime = { status: "PAID" as const, paidAt: { not: null }, OR: [{ subscriptionId: null }, { subscriptionId: { isSet: false } }] };
  if (filters.oneTimeOnly) clauses.push({ donations: { some: paidOneTime } });
  // No recurring donations exist here: a recurring-only audience is empty.
  if (filters.recurringFrequencies?.length || filters.recurringOnly) clauses.push({ id: { in: [] } });
  return clauses;
}
