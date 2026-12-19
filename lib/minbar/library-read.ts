import "server-only";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { pickTranslation, translationLocaleWhere } from "@/lib/i18n/translation-fallback";
import { videoLiveWhere, type VideoTypeValue } from "@/lib/content/video-write";
import { fillYoutubeTitles } from "@/lib/youtube/oembed";

/**
 * Public, read-only lists for the reports, video and programme pages.
 *
 * Every query hides unpublished or inactive rows at the database, so an
 * anonymous visitor can never receive a draft. Dashboard reads go through the
 * content editor, not through here.
 */

export interface LibraryReport {
  id: string;
  slug: string;
  title: string;
  description: string;
  fileUrl: string;
  coverImage: string;
  year: number | null;
}

export interface LibraryVideo {
  id: string;
  slug: string;
  type: VideoTypeValue;
  title: string;
  youtubeId: string;
  url: string;
  startSeconds: number | null;
  thumbnail: string;
  regionKey: string;
}

export interface LibraryEpisode {
  youtubeId: string;
  url: string;
  thumbnail: string;
  title: string;
  durationSeconds: number | null;
}

export interface LibraryPlaylist {
  id: string;
  slug: string;
  title: string;
  description: string;
  youtubePlaylistUrl: string;
  kind: "PROGRAM" | "SERIES";
  coverImage: string;
  episodes: LibraryEpisode[];
}

const CACHE_SECONDS = 60;

async function readReports(locale: string): Promise<LibraryReport[]> {
  const rows = await prisma.report.findMany({
    where: { isPublished: true },
    orderBy: [{ year: "desc" }, { order: "asc" }],
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      fileUrl: true,
      coverImage: true,
      year: true,
      translations: {
        where: translationLocaleWhere(locale),
        take: 2,
        select: { locale: true, title: true, description: true, fileUrl: true },
      },
    },
  });
  return rows.map((r) => {
    const t = pickTranslation(r.translations, locale);
    return {
      id: r.id,
      slug: r.slug,
      title: t?.title || r.title,
      /* Per-field fallback: a translated title with an empty description still shows the Arabic one. */
      description: t?.description || r.description || "",
      fileUrl: t?.fileUrl || r.fileUrl,
      coverImage: r.coverImage ?? "",
      year: r.year ?? null,
    };
  });
}

async function readVideos(locale: string, type: VideoTypeValue): Promise<LibraryVideo[]> {
  const rows = await prisma.video.findMany({
    where: videoLiveWhere(locale, type),
    orderBy: { order: "asc" },
    select: {
      id: true,
      slug: true,
      type: true,
      title: true,
      youtubeId: true,
      url: true,
      startSeconds: true,
      thumbnail: true,
      regionKey: true,
      translations: { where: translationLocaleWhere(locale), take: 2, select: { locale: true, title: true } },
    },
  });
  return rows.map((v) => ({
    id: v.id,
    slug: v.slug,
    type: v.type,
    title: pickTranslation(v.translations, locale)?.title || v.title,
    youtubeId: v.youtubeId ?? "",
    url: v.url ?? "",
    startSeconds: v.startSeconds ?? null,
    thumbnail: v.thumbnail ?? "",
    regionKey: v.regionKey ?? "",
  }));
}

async function readPlaylists(locale: string): Promise<LibraryPlaylist[]> {
  const rows = await prisma.videoPlaylist.findMany({
    where: { isActive: true },
    orderBy: { order: "asc" },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      youtubePlaylistUrl: true,
      kind: true,
      coverImage: true,
      translations: { where: translationLocaleWhere(locale), take: 2, select: { locale: true, title: true, description: true } },
      videos: {
        where: { isActive: true },
        orderBy: { order: "asc" },
        select: { youtubeId: true, url: true, thumbnail: true, title: true, durationSeconds: true },
      },
    },
  });
  const playlists = rows
    .map((p) => {
      const t = pickTranslation(p.translations, locale);
      return {
        id: p.id,
        slug: p.slug,
        title: t?.title || p.title,
        description: t?.description || p.description || "",
        youtubePlaylistUrl: p.youtubePlaylistUrl ?? "",
        kind: p.kind,
        coverImage: p.coverImage ?? "",
        episodes: p.videos.map((v) => ({
          youtubeId: v.youtubeId,
          url: v.url,
          thumbnail: v.thumbnail ?? "",
          title: v.title ?? "",
          durationSeconds: v.durationSeconds ?? null,
        })),
      };
    })
    /* A programme with no episode has nothing to open. */
    .filter((p) => p.episodes.length > 0);

  /* An episode pasted in without a title gets the one YouTube publishes for it. */
  return Promise.all(playlists.map(async (p) => ({ ...p, episodes: await fillYoutubeTitles(p.episodes) })));
}

/* Reads never throw into a page: an empty list renders the empty state. */
const cachedReports = unstable_cache(readReports, ["minbar-library-reports"], { revalidate: CACHE_SECONDS, tags: ["minbar-library"] });
const cachedVideos = unstable_cache(readVideos, ["minbar-library-videos"], { revalidate: CACHE_SECONDS, tags: ["minbar-library"] });
const cachedPlaylists = unstable_cache(readPlaylists, ["minbar-library-playlists"], { revalidate: CACHE_SECONDS, tags: ["minbar-library"] });

export async function listPublishedReports(locale: string): Promise<LibraryReport[]> {
  try {
    return await cachedReports(locale);
  } catch (e) {
    console.error("listPublishedReports failed", e);
    return [];
  }
}

export async function listPublishedVideos(locale: string, type: VideoTypeValue): Promise<LibraryVideo[]> {
  try {
    return await cachedVideos(locale, type);
  } catch (e) {
    console.error("listPublishedVideos failed", e);
    return [];
  }
}

export async function listPublishedPlaylists(locale: string): Promise<LibraryPlaylist[]> {
  try {
    return await cachedPlaylists(locale);
  } catch (e) {
    console.error("listPublishedPlaylists failed", e);
    return [];
  }
}
