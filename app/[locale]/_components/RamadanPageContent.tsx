"use client";

import { useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { Moon, Minus, Plus, ChevronUp, ChevronDown } from "lucide-react";
import { addLineToCart } from "@/lib/cart/client";
import { useCurrency } from "@/context/CurrencyContext";
import { getCurrency, getCurrencySymbol } from "@/hooks/useCampaignValue";
import { formatNumber } from "@/hooks/formatNumber";
import { isolateLtr } from "@/lib/campaign/funding";
import { CART_OPEN_EVENT } from "@/components/CartReminder";
import type { RamadanData } from "@/lib/ramadan/get-ramadan-data";

type Props = {
  data: RamadanData;
  /** Localized copy, passed in from the server page so this stays i18n-file-driven. */
  labels: {
    heroTitle: string;
    heroSubtitle: string;
    itemsLabel: string; // "N عنصر مُضاف"
    detailsShow: string;
    detailsHide: string;
    emptyBreakdown: string;
    donateButton: string;
    totalLabel: string;
  };
};

export default function RamadanPageContent({ data, labels }: Props) {
  const { data: session } = useSession();
  const signedIn = Boolean(session?.user);

  // Prices are stored in USD and shown in whatever currency the visitor picked, like every other
  // page. Without this the page printed a dollar sign over the stored number, so choosing Turkish
  // lira changed nothing and the cart was filled in USD whatever the visitor had selected.
  const { convertToCurrency } = useCurrency();
  const symbol = getCurrencySymbol();
  const conv = (usd: number) => convertToCurrency(usd)?.convertedValue ?? usd;
  // Whole units once an amount is worth rounding; a water jerrycan is $0.25, and in a strong
  // currency it stays below one unit, so small amounts keep their decimals.
  const money = (v: number) =>
    isolateLtr(`${symbol}${v >= 10 ? formatNumber(Math.round(v)) : v.toFixed(2)}`);

  // quantity per campaign id
  const [qty, setQty] = useState<Record<string, number>>({});
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const change = (id: string, delta: number) => {
    setQty((prev) => {
      const next = Math.max(0, (prev[id] ?? 0) + delta);
      return { ...prev, [id]: next };
    });
  };

  const { grandTotal, itemCount, breakdown } = useMemo(() => {
    let grandTotal = 0;
    let itemCount = 0;
    const breakdown: { name: string; subtotal: number }[] = [];
    for (const region of data.regions) {
      let subtotal = 0;
      for (const item of region.items) {
        const q = qty[item.id] ?? 0;
        subtotal += q * item.priceUSD;
        itemCount += q;
      }
      if (subtotal > 0) breakdown.push({ name: region.name, subtotal });
      grandTotal += subtotal;
    }
    return { grandTotal, itemCount, breakdown };
  }, [qty, data.regions]);

  const handleDonate = async () => {
    if (submitting || grandTotal <= 0) return;
    setSubmitting(true);
    try {
      for (const region of data.regions) {
        for (const item of region.items) {
          const q = qty[item.id] ?? 0;
          if (q <= 0) continue;
          const amountUSD = Math.round(q * item.priceUSD * 100) / 100;
          // Charged in the visitor's own currency, recorded in USD — the same split the
          // waqf and project pages use, so one checkout can hold lines from any of them.
          const amount = Math.round(conv(amountUSD) * 100) / 100;
          await addLineToCart(
            {
              campaign: { id: item.id, title: `${item.label} — ${region.name}` },
              amount,
              amountUSD,
              currency: getCurrency(),
              shareCount: q,
              label: item.label,
            },
            signedIn,
          );
        }
      }
      window.dispatchEvent(new CustomEvent(CART_OPEN_EVENT));
      setQty({});
      setDetailsOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div dir="auto" className="min-h-screen bg-offwhite font-arabic">
      {/* Hero */}
      <div className="relative overflow-hidden bg-gradient-to-b from-deep to-navy px-4 pt-7 pb-6 text-center text-offwhite sm:px-6 sm:pt-9 sm:pb-8">
        <div className="relative z-10 mx-auto flex max-w-3xl items-center justify-center gap-2">
          <Moon className="h-6 w-6 shrink-0 text-gold sm:h-7 sm:w-7" />
          <h1 className="text-xl font-bold sm:text-2xl md:text-3xl">{labels.heroTitle}</h1>
          <Moon className="h-6 w-6 shrink-0 scale-x-[-1] text-gold sm:h-7 sm:w-7" />
        </div>
        <p className="relative z-10 mx-auto mt-2 max-w-xl text-sm text-ice sm:text-base">{labels.heroSubtitle}</p>
        {/* simple dome-silhouette strip */}
        <svg
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 w-full text-navy/60"
          viewBox="0 0 400 32"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path
            d="M0,32 L0,20 Q20,0 40,20 Q60,0 80,20 Q100,0 120,20 Q140,0 160,20 Q180,0 200,20 Q220,0 240,20 Q260,0 280,20 Q300,0 320,20 Q340,0 360,20 Q380,0 400,20 L400,32 Z"
            fill="currentColor"
          />
        </svg>
      </div>

      {/* Region cards */}
      <div className="mx-auto w-full max-w-[1800px] px-4 pb-32 pt-6 sm:px-6 sm:pb-40 md:pt-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.regions.map((region) => (
            <div key={region.key} className="rounded-2xl border border-line bg-white p-4 shadow-sm sm:p-5">
              <h2 className="mb-3 text-base font-bold text-deep sm:text-lg">{region.name}</h2>
              <div className="space-y-3">
                {region.items.map((item) => {
                  const q = qty[item.id] ?? 0;
                  return (
                    <div key={item.id} className="flex items-center justify-between gap-3 border-b border-line pb-3 last:border-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-deep sm:text-[15px]">{item.label}</p>
                        <p className="text-xs text-soft sm:text-sm" dir="ltr">
                          {money(conv(item.priceUSD))}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => change(item.id, -1)}
                          disabled={q === 0}
                          className="flex h-11 w-11 items-center justify-center rounded-full border border-line text-deep disabled:opacity-30"
                          aria-label="-"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-6 text-center text-sm font-semibold text-deep">{q}</span>
                        <button
                          type="button"
                          onClick={() => change(item.id, 1)}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-burgundy text-white"
                          aria-label="+"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fixed bottom total bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 sm:px-4"
        style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))", pointerEvents: "none" }}
      >
        <div className="flex w-full max-w-[760px] flex-col-reverse gap-2" style={{ pointerEvents: "auto" }}>
          {detailsOpen && (
            <div className="rounded-2xl bg-white/95 p-3 shadow-lg ring-1 ring-black/5 backdrop-blur sm:p-4">
              <p className="mb-2 text-xs text-soft">
                {labels.itemsLabel.replace("{{n}}", String(itemCount))}
              </p>
              {breakdown.length === 0 ? (
                <p className="text-xs text-soft">{labels.emptyBreakdown}</p>
              ) : (
                <div className="grid max-h-[30vh] grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto sm:grid-cols-3">
                  {breakdown.map((row) => (
                    <div key={row.name} className="flex items-center justify-between gap-2 text-xs text-deep sm:text-sm">
                      <span className="truncate">{row.name}</span>
                      <span dir="ltr" className="shrink-0 font-medium">{money(conv(row.subtotal))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="flex items-center gap-3 rounded-2xl bg-deep px-4 py-2.5 text-offwhite shadow-lg sm:px-5 sm:py-3">
            <button
              type="button"
              onClick={() => setDetailsOpen((v) => !v)}
              className="flex shrink-0 items-center gap-1 text-xs text-ice sm:text-sm"
            >
              {detailsOpen ? labels.detailsHide : labels.detailsShow}
              {detailsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
            </button>
            <div className="min-w-0 flex-1 text-center">
              <p className="text-[10px] text-ice sm:text-xs">{labels.totalLabel}</p>
              <p className="text-base font-bold text-gold sm:text-lg" dir="ltr">
                {money(conv(grandTotal))}
              </p>
            </div>
            <button
              type="button"
              onClick={handleDonate}
              disabled={grandTotal <= 0 || submitting}
              className="shrink-0 rounded-xl bg-burgundy px-3 py-2 text-xs font-bold text-white disabled:opacity-40 sm:px-4 sm:text-sm"
            >
              {labels.donateButton}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
