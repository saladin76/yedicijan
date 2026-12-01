/**
 * Display-only gateway diagnostics (ported from Minber al-Aqsa, Yedicihan's gateways only:
 * Albaraka and PayFor). No persistence, settlement, capture or retry dependencies.
 * Minber's PayPal checkout inspection is not ported (no PayPal in Yedicihan).
 */
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

type GatewayAmountInput = {
  provider: string | null;
  providerRaw: unknown;
};

/** A request snapshot proves the amount attempted; only the ledger records confirmed money. */
export function gatewayDisplayAmounts(donation: GatewayAmountInput) {
  const raw = record(donation.providerRaw);
  let requestedGatewayAmount: number | null = null;
  let requestedGatewayCurrency: string | null = null;
  if (donation.provider === "ALBARAKA") {
    const request = record(raw.albarakaRequest);
    const minor = Number(request.amount);
    const code = String(request.currencyCode ?? "");
    if (Number.isFinite(minor) && minor > 0 && ["TL", "US", "EU"].includes(code)) {
      requestedGatewayAmount = minor / 100;
      requestedGatewayCurrency = ({ TL: "TRY", US: "USD", EU: "EUR" } as Record<string, string>)[code];
    }
  }
  return { requestedGatewayAmount, requestedGatewayCurrency };
}
