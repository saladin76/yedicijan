import { ar, type Locale } from "date-fns/locale";

/** date-fns locale for the dashboard: always Arabic (the dashboard has one language). */
export function dashDateLocale(): Locale {
  return ar;
}
