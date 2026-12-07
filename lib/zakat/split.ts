/**
 * Splits a zakat amount equally between n countries, in cents: every share is rounded down and
 * the last one takes what is left, so the shares always add up to the total exactly.
 */
export function splitEqually(total: number, n: number): number[] {
  if (!(n > 0) || !(total > 0)) return Array.from({ length: Math.max(0, n) }, () => 0);
  const each = Math.floor((total / n) * 100) / 100;
  const out = Array.from({ length: n }, () => each);
  out[n - 1] = Math.round((total - each * (n - 1)) * 100) / 100;
  return out;
}
