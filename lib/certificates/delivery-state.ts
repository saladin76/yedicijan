/**
 * Per-channel delivery state of a manually issued document
 * (`IssuedCertificate.deliveryState`). Ported from Minber al-Aqsa's
 * `lib/donations/gift-delivery-state.ts` (#320 gift donations are not ported;
 * only the state shape the document delivery shares with it is needed).
 */
export type DocumentChannelState = { status: "SENDING" | "SENT" | "FAILED"; at: string; reason?: string; providerMessageId?: string | null };
export type DocumentDeliveryState = Partial<Record<"EMAIL" | "WHATSAPP", DocumentChannelState>>;

export function readDocumentDeliveryState(raw: unknown): DocumentDeliveryState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const result: DocumentDeliveryState = {};
  for (const channel of ["EMAIL", "WHATSAPP"] as const) {
    const value = (raw as Record<string, unknown>)[channel];
    if (!value || typeof value !== "object") continue;
    const state = value as DocumentChannelState;
    if (["SENDING", "SENT", "FAILED"].includes(state.status) && typeof state.at === "string") result[channel] = state;
  }
  return result;
}
