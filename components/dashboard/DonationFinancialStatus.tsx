"use client";

import { dt } from "@/lib/dashboard/i18n";

/**
 * The donation status pill of the dashboard tables and the gateway popup (ported from Minber al-Aqsa).
 *
 * Yedicihan adaptation: Minber also reads its refund / void ledger here (refunded, partially refunded,
 * voided at the bank). That ledger is written by Minber's bank-operations engine, which calls the
 * banks, so it is payment code and is not ported. The pill therefore shows the donation status only:
 * settled (paid with a settlement date), failed, or awaiting confirmation.
 */
export type DonationFinancialStatusValue = "PENDING" | "PAID" | "FAILED";
export type FinancialStatusDonation = { status?: DonationFinancialStatusValue | string | null; paidAt?: string | Date | null; securityMode?: string | null };
export function DonationFinancialStatus({ donation, onFailure }: { donation: FinancialStatusDonation; onFailure?: () => void }) {
  const settled = Boolean(donation.paidAt) && donation.status === "PAID";
  const label = donation.status === "FAILED" ? dt("فاشل") : settled ? dt("ناجح") : dt("قيد التأكيد");
  const color = donation.status === "FAILED" ? "bg-red-100 text-red-700" : settled ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700";
  const content = <>{label}{donation.securityMode ? <bdi dir="ltr">{` ${donation.securityMode}`}</bdi> : null}</>;
  const className = `inline-flex w-max items-center gap-1 rounded-full px-1.5 py-px text-[11px] font-medium ${color}`;
  return donation.status === "FAILED" && onFailure
    ? <button type="button" className={className} onClick={onFailure} title={dt("عرض رسالة الخطأ من بوابة الدفع")}>{content}</button>
    : <span className={className}>{content}</span>;
}
