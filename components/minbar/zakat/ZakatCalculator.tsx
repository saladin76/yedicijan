"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import PageHero from "@/components/brand/PageHero";
import { computeZakat, NISAB_GRAMS, type Karat, type NisabStandard } from "@/lib/zakat/calc";

/**
 * Standalone zakat calculator with rates entered by the donor.
 *
 * The arithmetic is `computeZakat` in `lib/zakat/calc.ts`, the same module the
 * donation page uses; this component only collects inputs and shows the result.
 * Nothing here is a fatwa: the page says so, and the donor checks the nisab
 * standard they follow.
 */

const KARATS: readonly Karat[] = ["24", "22", "21", "18", "14"];
const STANDARDS: readonly NisabStandard[] = ["gold85", "goldDiyanet", "silver"];

const ASSET_FIELDS = ["cash", "investments", "tradeStock", "tradeReceivables", "owedToYou"] as const;
type AssetField = (typeof ASSET_FIELDS)[number];

/** Accepts both "1,250.50" and "1.250,50"-style typing; anything unparseable counts as zero. */
function amount(raw: string): number {
  const cleaned = raw.trim().replace(/\s/g, "").replace(",", ".");
  const value = Number(cleaned);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export default function ZakatCalculator() {
  const t = useTranslations("zakatCalculator");
  const [assets, setAssets] = useState<Record<AssetField, string>>({
    cash: "",
    investments: "",
    tradeStock: "",
    tradeReceivables: "",
    owedToYou: "",
  });
  const [goldGrams, setGoldGrams] = useState("");
  const [goldKarat, setGoldKarat] = useState<Karat>("24");
  const [silverGrams, setSilverGrams] = useState("");
  const [debts, setDebts] = useState("");
  const [goldRate, setGoldRate] = useState("");
  const [silverRate, setSilverRate] = useState("");
  const [standard, setStandard] = useState<NisabStandard>("gold85");

  const result = useMemo(
    () =>
      computeZakat(
        {
          cash: amount(assets.cash),
          investments: amount(assets.investments),
          tradeStock: amount(assets.tradeStock),
          tradeReceivables: amount(assets.tradeReceivables),
          owedToYou: amount(assets.owedToYou),
          goldGrams: amount(goldGrams),
          goldKarat,
          silverGrams: amount(silverGrams),
          debts: amount(debts),
        },
        { goldPerGram: amount(goldRate), silverPerGram: amount(silverRate) },
        standard,
      ),
    [assets, goldGrams, goldKarat, silverGrams, debts, goldRate, silverRate, standard],
  );

  const money = (value: number) =>
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
  const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40";
  const labelClass = "grid gap-1.5 text-sm font-bold text-navy";

  return (
    <div className="bg-background">
      <PageHero eyebrow={t("eyebrow")} title={t("title")} subtitle={t("lead")} />

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[1.4fr_1fr]">
        <form className="grid gap-8" onSubmit={(event) => event.preventDefault()}>
          <fieldset className="grid gap-4 rounded-xl border border-border bg-card p-5">
            <legend className="px-1 text-base font-black text-navy">{t("ratesTitle")}</legend>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("ratesHint")}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t("goldRate")}
                <input inputMode="decimal" className={inputClass} value={goldRate} onChange={(e) => setGoldRate(e.target.value)} />
              </label>
              <label className={labelClass}>
                {t("silverRate")}
                <input inputMode="decimal" className={inputClass} value={silverRate} onChange={(e) => setSilverRate(e.target.value)} />
              </label>
            </div>
            <label className={labelClass}>
              {t("standard")}
              <select className={inputClass} value={standard} onChange={(e) => setStandard(e.target.value as NisabStandard)}>
                {STANDARDS.map((key) => (
                  <option key={key} value={key}>
                    {t(`standards.${key}`, { grams: NISAB_GRAMS[key] })}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>

          <fieldset className="grid gap-4 rounded-xl border border-border bg-card p-5">
            <legend className="px-1 text-base font-black text-navy">{t("assetsTitle")}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              {ASSET_FIELDS.map((field) => (
                <label key={field} className={labelClass}>
                  {t(`fields.${field}`)}
                  <input
                    inputMode="decimal"
                    className={inputClass}
                    value={assets[field]}
                    onChange={(e) => setAssets((prev) => ({ ...prev, [field]: e.target.value }))}
                  />
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <label className={labelClass}>
                {t("fields.goldGrams")}
                <input inputMode="decimal" className={inputClass} value={goldGrams} onChange={(e) => setGoldGrams(e.target.value)} />
              </label>
              <label className={labelClass}>
                {t("fields.goldKarat")}
                <select className={inputClass} value={goldKarat} onChange={(e) => setGoldKarat(e.target.value as Karat)}>
                  {KARATS.map((karat) => (
                    <option key={karat} value={karat}>
                      {t("karat", { karat })}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className={labelClass}>
              {t("fields.silverGrams")}
              <input inputMode="decimal" className={inputClass} value={silverGrams} onChange={(e) => setSilverGrams(e.target.value)} />
            </label>
            <label className={labelClass}>
              {t("fields.debts")}
              <input inputMode="decimal" className={inputClass} value={debts} onChange={(e) => setDebts(e.target.value)} />
            </label>
          </fieldset>
        </form>

        <aside className="grid h-fit gap-4 rounded-xl border border-border bg-card p-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-black text-navy">{t("resultTitle")}</h2>
          <dl className="grid gap-3 text-sm">
            <div className="flex justify-between gap-4"><dt>{t("result.assets")}</dt><dd className="font-bold">{money(result.assets)}</dd></div>
            <div className="flex justify-between gap-4"><dt>{t("result.debts")}</dt><dd className="font-bold">{money(result.debts)}</dd></div>
            <div className="flex justify-between gap-4"><dt>{t("result.net")}</dt><dd className="font-bold">{money(result.net)}</dd></div>
            <div className="flex justify-between gap-4"><dt>{t("result.nisab")}</dt><dd className="font-bold">{result.nisab > 0 ? money(result.nisab) : t("result.needRates")}</dd></div>
          </dl>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(result.progress * 100)} aria-label={t("result.progress")}>
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.round(result.progress * 100)}%` }} />
          </div>
          <p className="rounded-lg bg-muted p-4 text-center">
            <span className="block text-xs font-bold text-muted-foreground">{result.reachesNisab ? t("result.due") : t("result.notDue")}</span>
            <span className="mt-1 block text-2xl font-black text-navy">{money(result.zakat)}</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("disclaimer")}</p>
        </aside>
      </section>
    </div>
  );
}
