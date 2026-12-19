/**
 * RFC 4180 CSV cell encoding with spreadsheet formula-injection protection.
 *
 * - Every field is wrapped in double quotes and embedded quotes are doubled.
 * - Text starting with = + - @ tab or CR is prefixed with an apostrophe so Excel and
 *   Sheets show it as text instead of evaluating it as a formula. Real numbers are
 *   exempt (a negative amount such as -5 is data, not a formula).
 */
export function csvCell(value: unknown): string {
  if (value == null) return '""';
  let text: string;
  if (value instanceof Date) {
    text = Number.isNaN(value.getTime()) ? "" : value.toISOString();
  } else {
    text = String(value);
  }
  if (typeof value !== "number" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

/** Join already-encoded cells into one CSV line. */
export function csvLine(values: unknown[]): string {
  return values.map(csvCell).join(",");
}
