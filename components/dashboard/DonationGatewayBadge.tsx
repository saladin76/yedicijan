"use client";

import { HandCoins, Landmark } from "lucide-react";
import { dt } from "@/lib/dashboard/i18n";

/**
 * Ported from Minber al-Aqsa: the «البوابة» cell of the donation tables. Display only — it shows
 * which gateway recorded the donation and opens the existing details popup. Yedicihan's gateways
 * are Albaraka (TRY) and PayFor/Ziraat (other currencies); older stored providers are shown as
 * recorded. Transfer receipts are not ported, so a bank transfer is always a statement import.
 */
export const GATEWAY_LOGOS: Record<string, { src: string; alt: string; className: string }> = {
  ALBARAKA: { src: "/banks/albaraka.png", alt: "Albaraka Türk", className: "h-6 w-[76px] object-cover rounded bg-white" },
  // Yedicihan's own Ziraat image, as the table showed it before the port.
  PAYFOR: { src: "/ziraat.jpg", alt: "PayFor", className: "h-8 w-auto max-w-[72px] object-contain rounded" },
};

export const GATEWAY_NAMES: Record<string, string> = {
  ALBARAKA: "Albaraka Türk",
  PAYFOR: "Ziraat Katılım (PayFor)",
  BANK_TRANSFER: "Bank transfer",
  MANUAL: "Manual",
};

type Props = {
  donation: { id: string; provider?: string | null };
  /** Opens the gateway popup for this donation. */
  onOpen: () => void;
};

const BUTTON = "inline-flex items-center rounded hover:opacity-80 hover:scale-[1.03] active:scale-95 transition-all";

export function DonationGatewayBadge({ donation, onOpen }: Props) {
  const provider = donation.provider ?? null;
  const logo = provider ? GATEWAY_LOGOS[provider] : undefined;

  if (logo) {
    return (
      <button type="button" onClick={onOpen} className={BUTTON} title={dt("عرض تفاصيل بوابة الدفع")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- matches the table's previous plain logo */}
        <img src={logo.src} alt={logo.alt} className={logo.className} />
      </button>
    );
  }

  if (provider === "BANK_TRANSFER") {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-brand/10 text-brand"
        title={dt("تبرع عبر تحويل بنكي — مستورد من كشف الحساب")}
      >
        <Landmark className="w-3 h-3" />
        {dt("تحويل بنكي")}
      </span>
    );
  }

  if (provider === "MANUAL") {
    return (
      <span
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-600"
        title={dt("تبرع أُضيف يدويًا من لوحة التحكم")}
      >
        <HandCoins className="w-3 h-3" />
        {dt("يدوي")}
      </span>
    );
  }

  // Any other stored gateway (incl. historical rows) — shown as recorded.
  if (provider) return <span className="text-slate-500 text-xs" dir="ltr">{provider}</span>;

  return <span className="text-slate-400 text-xs">—</span>;
}
