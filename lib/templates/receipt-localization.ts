import type { SupportedLocale } from "../locales";

/** Yedicihan's official name per site language (as AboutUs.associationName and the e-mail sender name). */
export const RECEIPT_BRANDS: Record<SupportedLocale, string> = {
  ar: "الهيئة الدولية للإغاثة الإنسانية", en: "Yedicihan International Solidarity Association",
  fr: "Association Internationale de Solidarité Yedicihan", tr: "Yedicihan Uluslararası Yardımlaşma Derneği",
  id: "Asosiasi Solidaritas Internasional Yedicihan", pt: "Associação Internacional de Solidariedade Yedicihan",
  es: "Asociación Internacional de Solidaridad Yedicihan", de: "Yedicihan Internationaler Solidaritätsverein",
};

export const RECEIPT_BANK_COPY: Record<SupportedLocale, readonly [string, string]> = {
  ar: ["المقابل البنكي لنفس التبرع", "عولجت هذه العملية بالليرة التركية عبر البنك التركي وفق سعر الصرف المثبت عند الدفع."],
  tr: ["Aynı bağışın bankada tahsil edilen karşılığı", "Bu ödeme, Türkiye’deki bankamız aracılığıyla ödeme anında belirlenen kur üzerinden Türk lirası olarak işlenmiştir."],
  en: ["Bank charge for this same donation", "This payment was processed in Turkish lira through our Turkish bank at the exchange rate fixed at the time of payment."],
  fr: ["Montant bancaire correspondant au même don", "Ce paiement a été traité en livres turques par notre banque en Turquie, au taux de change fixé lors du paiement."],
  de: ["Bankseitiger Gegenwert derselben Spende", "Diese Zahlung wurde über unsere Bank in der Türkei zum beim Bezahlen festgelegten Wechselkurs in türkischer Lira abgewickelt."],
  es: ["Importe bancario correspondiente a esta misma donación", "Este pago se procesó en liras turcas a través de nuestro banco en Turquía, al tipo de cambio fijado al pagar."],
  id: ["Nilai yang ditagihkan bank untuk donasi yang sama", "Pembayaran ini diproses dalam lira Turki melalui bank kami di Turki dengan kurs yang ditetapkan saat pembayaran."],
  pt: ["Valor bancário correspondente ao mesmo donativo", "Este pagamento foi processado em liras turcas pelo nosso banco na Turquia, à taxa de câmbio fixada no momento do pagamento."],
};

export function receiptLocale(locale: string): SupportedLocale {
  const key = locale.toLowerCase().split(/[-_]/)[0].replace(/^nb$/, "no");
  return key in RECEIPT_BRANDS ? key as SupportedLocale : "en";
}

/** Only replace the known legacy bilingual closing, never names, links or user content. */
export function localizeReceiptFooter(text: string, locale: string): string {
  return text.replace(/Minbar Al-Aqsa\s*\|\s*منبر الأقصى/g, RECEIPT_BRANDS[receiptLocale(locale)]);
}

export type ReceiptPaymentEvidence = {
  provider?: string | null; providerOrderId?: string | null; providerRaw?: unknown;
  paidAt?: Date | string | null; status?: string;
};
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** A paid order AND its matching immutable request snapshot are required. No FX lookup.
 * Albaraka stores minor units; PayFor stores a decimal amount. Recurring charges
 * have their own cycle/order snapshot and must never reuse a signup's conversion. */
export function confirmedTryCharge(donation: ReceiptPaymentEvidence): number | null {
  if (!donation.paidAt || !Number.isFinite(new Date(donation.paidAt).getTime()) || donation.status && donation.status !== "PAID" || !donation.providerOrderId) return null;
  const raw = record(donation.providerRaw);
  const requests = donation.provider === "ALBARAKA" ? [record(raw.albarakaRequest), record(raw.albarakaRecurring)]
    : donation.provider === "PAYFOR" ? [record(raw.payforRequest)] : [];
  for (const request of requests) {
    if (request.orderId !== donation.providerOrderId) continue;
    if (donation.provider === "ALBARAKA") {
      if (request.currencyCode !== "TL" || !/^[1-9]\d*$/.test(String(request.amount))) continue;
      const minor = Number(request.amount);
      if (Number.isSafeInteger(minor)) return minor / 100;
    } else if (String(request.currency) === "949" && /^\d+(?:\.\d{1,2})?$/.test(String(request.purchAmount))) {
      const amount = Number(request.purchAmount);
      if (Number.isFinite(amount) && amount > 0 && Number.isSafeInteger(Math.round(amount * 100))) return amount;
    }
  }
  return null;
}

export function receiptMoney(amount: number, currency: string, locale: string): string {
  return new Intl.NumberFormat(receiptLocale(locale), { style: "currency", currency, currencyDisplay: "name" }).format(amount);
}

export function receiptDate(date: Date | string, locale: string): string {
  const value = new Date(date);
  return Number.isFinite(value.getTime()) ? new Intl.DateTimeFormat(receiptLocale(locale), { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(value) : "";
}
