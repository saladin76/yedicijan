"use client";

import { ExternalLink } from "lucide-react";
import { dt } from "@/lib/dashboard/i18n";
import type { ContentKind, ContentRecord, TextValues } from "@/lib/content-editor/contracts";

/**
 * Minber al-Aqsa renders a live draft of its own public pages here. Yedicihan's public pages are its own design
 * (not Minber's components), so the editor does not draw a draft preview: it links to the page as published.
 */
export function PublicPagePreview({ kind, locale, settings }: { kind: ContentKind; id: string; locale: string; changes: TextValues; settings: ContentRecord }) {
  const slug = typeof (settings as { slug?: unknown }).slug === "string" ? (settings as { slug: string }).slug : "";
  const prefix = kind === "campaigns" ? "campaign" : kind === "categories" ? "category" : kind === "blog" ? "blog" : null;
  const href = prefix && slug ? `/${locale}/${prefix}/${encodeURIComponent(slug)}` : null;
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600" dir="rtl">
      <p className="font-semibold text-slate-800">{dt("المعاينة الحية غير متاحة")}</p>
      <p className="mt-1">{dt("صفحات الموقع العامة لها تصميمها الخاص، لذلك لا تُرسم مسودة المعاينة هنا. احفظ التغييرات ثم افتح الصفحة المنشورة.")}</p>
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-brand hover:underline">
          {dt("فتح الصفحة المنشورة")} <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : null}
    </div>
  );
}
