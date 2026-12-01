/**
 * A recipient's WhatsApp number for a manually issued document: digits only,
 * with a leading `+` (what WhatsApp's API takes). Arabic-Indic and
 * Extended Arabic-Indic digits are accepted; a national number without its
 * country code is refused.
 *
 * Minber al-Aqsa keeps this as `normalizeGiftPhone` in its gift-donation
 * module (#320, not ported); only this pure helper is needed here.
 */
export function normalizeDocumentPhone(raw: string): string | null {
  const latin = raw.replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 0x6f0));
  const digits = latin.replace(/[^\d]/g, "").replace(/^00/, "");
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  return `+${digits}`;
}
