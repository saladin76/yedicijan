import { redirect } from "next/navigation";

/**
 * Minber retired its archive dashboard and sends every /dashboard/archive/* bookmark away
 * (an optional catch-all there). Yedicihan keeps its live archive: /dashboard/archive and its
 * sub-pages are matched first by their own page.tsx files, and an optional catch-all cannot sit
 * next to archive/page.tsx. This required catch-all only catches the paths no archive page
 * serves (old or mistyped links) and returns them to the archive home instead of a 404.
 */
export default function UnknownArchivePathRoute() {
  redirect("/dashboard/archive");
}
