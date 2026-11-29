import { createElement, Fragment, type ReactNode } from "react";

/**
 * Dashboard text helpers. Yedicihan's dashboard is Arabic only, so these return
 * the Arabic text as written. They keep the same signatures as Minber al-Aqsa's
 * dashboard i18n module so ported code needs no rewriting, without adding any
 * dashboard language: there is no catalogue, no language cookie and no toggle.
 */

export const DASH_LOCALES = ["ar"] as const;
export type DashLocale = (typeof DASH_LOCALES)[number];
/** Kept for API compatibility with ported code; nothing sets this cookie here. */
export const DASH_LOCALE_COOKIE = "dash-locale";

/* The three functions below keep Minber's signatures; their argument is ignored on purpose. */
/* eslint-disable @typescript-eslint/no-unused-vars */

/** Always Arabic: the dashboard has one language. */
export function parseDashLocale(value?: string | null): DashLocale {
  return "ar";
}

/** No-op: the dashboard language cannot change. */
export function setDashLocale(locale: DashLocale): void {}

/** No-op: the dashboard language cannot change. */
export function setDashRequestLocale(locale: DashLocale): void {}

/* eslint-enable @typescript-eslint/no-unused-vars */

export function getDashLocale(): DashLocale {
  return "ar";
}

/** Returns `text`, with `{0}`, `{1}`… filled from `params`. */
export function dt(text: string, params?: readonly unknown[]): string {
  if (!params) return text;
  return text.replace(/\{(\d+)\}/g, (_, i: string) => String(params[Number(i)] ?? ""));
}

/** `dt` for JSX children, where a parameter may itself be an element. */
export function dtx(text: string, params: readonly unknown[]): ReactNode {
  if (params.every((p) => p == null || typeof p !== "object")) return dt(text, params);
  const parts = text.split(/\{(\d+)\}/);
  return parts.map((part, i) =>
    i % 2 ? createElement(Fragment, { key: i }, params[Number(part)] as ReactNode) : part,
  );
}

/** A module-level list of labels: returned unchanged (Arabic only). */
export function dtList<T extends readonly string[]>(items: T): T {
  return items;
}

/** Text that arrives at runtime: returned unchanged (Arabic only). */
export function dtMaybe(text: string): string {
  return text;
}

/** The dashboard is always right-to-left. */
export function dashDir(): "rtl" | "ltr" {
  return "rtl";
}

/** The `Intl` locale for a formatter written as `"ar-EG"`: always unchanged here. */
export function dashIntl(arabicLocale: string): string {
  return arabicLocale;
}
