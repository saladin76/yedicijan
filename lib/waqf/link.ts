/**
 * Waqf page links: ?type=general|designated, &fund=<key or kind>,…, &project=<id or slug>,…,
 * &shares=<n> (only with a single choice). Returns the tab and the preselected choices.
 */
export type WaqfLine = { key: string; qty: number };
export const MAX_SHARES = 9999;
export const clampShares = (n: number) => Math.max(1, Math.min(MAX_SHARES, Math.floor(n) || 1));

export function parseWaqfLink(
  search: string,
  funds: { key: string; kind: string }[],
  projects: { id: string; slug?: string | null }[],
  showDesignated: boolean,
): { mode: "general" | "pick" | null; lines: WaqfLine[] } {
  const sp = new URLSearchParams(search);
  const type = sp.get("type");
  const mode = type === "designated" && showDesignated ? "pick" : type === "general" ? "general" : null;
  const lines: WaqfLine[] = [];
  const push = (key: string) => {
    if (!lines.some((l) => l.key === key)) lines.push({ key, qty: 1 });
  };
  for (const k of (sp.get("fund") ?? "").split(",").filter(Boolean)) {
    const f = funds.find((x) => x.key === k) ?? funds.find((x) => x.kind === k);
    if (f) push(`f:${f.key}`);
  }
  if (showDesignated) {
    for (const k of (sp.get("project") ?? "").split(",").filter(Boolean)) {
      const p = projects.find((x) => x.id === k || (x.slug && x.slug === k));
      if (p) push(`p:${p.id}`);
    }
  }
  const n = parseInt(sp.get("shares") ?? "", 10);
  if (lines.length === 1 && n > 1) lines[0].qty = clampShares(n);
  // Nothing named: the designated tab starts with its first project, otherwise the first fund.
  if (!lines.length) {
    if (mode === "pick" && projects[0]) lines.push({ key: `p:${projects[0].id}`, qty: 1 });
    else if (funds[0]) lines.push({ key: `f:${funds[0].key}`, qty: 1 });
  }
  return { mode, lines };
}
