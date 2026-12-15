import { useTranslations } from "next-intl";
import PageHero from "@/components/brand/PageHero";
import type { LibraryReport } from "@/lib/minbar/library-read";

/**
 * Published reports, newest year first. Each report opens its PDF in a new
 * tab. A row with no file is not rendered: a report that links nowhere is
 * worse than no report.
 */
export default function ReportsPage({ reports, title, lead }: { reports: readonly LibraryReport[]; title: string; lead: string }) {
  const t = useTranslations("library");
  const shown = reports.filter((report) => report.fileUrl);

  return (
    <div className="bg-background">
      <PageHero eyebrow={t("reportsEyebrow")} title={title} subtitle={lead} />

      <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        {shown.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">{t("noReports")}</p>
        ) : (
          <ul className="grid gap-4">
            {shown.map((report) => (
              <li key={report.id} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center">
                {report.coverImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={report.coverImage} alt="" loading="lazy" className="h-28 w-20 flex-none rounded-md object-cover" />
                ) : null}
                <div className="grid min-w-0 flex-1 gap-1.5">
                  {report.year ? <span className="text-xs font-bold text-primary">{report.year}</span> : null}
                  <h2 className="text-lg font-black text-navy">{report.title}</h2>
                  {report.description ? <p className="text-sm leading-relaxed text-muted-foreground">{report.description}</p> : null}
                </div>
                <a
                  href={report.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-fit flex-none items-center rounded-full bg-primary px-5 py-2 text-sm font-bold text-primary-foreground hover:opacity-90"
                >
                  {t("downloadReport")}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
