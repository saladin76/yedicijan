/**
 * The figures the donor page's summary draws from the donor's own rows: no second query, and the same rows
 * the tables below show, so the two can never disagree. Pure.
 */
type Row = {
  outcome: "SUCCESS" | "PENDING" | "FAILED";
  recoveredLater?: boolean;
  paymentMethod?: string | null;
  certificates?: unknown[];
  campaigns: { title: string }[];
  categories: { name: string }[];
  waqf?: { unit: string; count: number }[];
};

export function summarizeDonorFile(rows: readonly Row[]) {
  const projects = new Map<string, number>();
  let failed = 0, certificates = 0, pendingTransfers = 0;
  for (const row of rows) {
    if (row.outcome === "FAILED") { if (!row.recoveredLater) failed += 1; continue; }
    if (row.outcome === "PENDING") { if (row.paymentMethod === "BANK_TRANSFER") pendingTransfers += 1; continue; }
    certificates += row.certificates?.length ?? 0;
    const names = row.campaigns.length ? row.campaigns.map((c) => c.title) : row.categories.map((c) => c.name);
    for (const name of new Set(names)) projects.set(name, (projects.get(name) ?? 0) + 1);
  }
  return {
    failed, certificates, pendingTransfers,
    topProjects: [...projects.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5).map(([name, count]) => ({ name, count })),
  };
}
