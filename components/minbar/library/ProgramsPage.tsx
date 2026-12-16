"use client";

import { useTranslations } from "next-intl";
import PageHero from "@/components/brand/PageHero";
import { describeVideoSource } from "@/lib/content/video-platform";
import VideoModal, { useVideoModal } from "@/components/minbar/library/VideoModal";
import type { LibraryPlaylist } from "@/lib/minbar/library-read";

/**
 * Video programmes: each published playlist with its episodes in order.
 * Episodes open in the overlay player; the playlist's own YouTube link is kept
 * as a secondary action for visitors who want the full channel list.
 */
export default function ProgramsPage({ playlists, title, lead }: { playlists: readonly LibraryPlaylist[]; title: string; lead: string }) {
  const t = useTranslations("library");
  const { embed, open, close } = useVideoModal();

  return (
    <div className="bg-background">
      <PageHero eyebrow={t("programsEyebrow")} title={title} subtitle={lead} />

      <section className="mx-auto grid max-w-6xl gap-14 px-4 py-12 sm:px-6">
        {playlists.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">{t("noPrograms")}</p>
        ) : null}

        {playlists.map((playlist) => (
          <article key={playlist.id} className="grid gap-5">
            <header className="grid gap-2">
              <span className="text-xs font-bold text-primary">{playlist.kind === "SERIES" ? t("kindSeries") : t("kindProgram")}</span>
              <h2 className="text-2xl font-black text-navy sm:text-3xl">{playlist.title}</h2>
              {playlist.description ? <p className="max-w-3xl leading-loose text-muted-foreground">{playlist.description}</p> : null}
              {playlist.youtubePlaylistUrl ? (
                <a href={playlist.youtubePlaylistUrl} target="_blank" rel="noopener noreferrer" className="w-fit text-sm font-bold text-primary underline-offset-4 hover:underline">
                  {t("openChannelList")}
                </a>
              ) : null}
            </header>

            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {playlist.episodes.map((episode, index) => {
                const media = describeVideoSource({ youtubeId: episode.youtubeId, url: episode.url });
                const image = episode.thumbnail || `https://i.ytimg.com/vi/${episode.youtubeId}/hqdefault.jpg`;
                const label = episode.title || t("episodeFallback", { number: index + 1 });
                return (
                  <li key={`${playlist.id}-${index}`}>
                    <a
                      href={media.watchUrl ?? episode.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative block aspect-video overflow-hidden rounded-xl bg-navy shadow-md"
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                        if (!media.embedUrl) return;
                        event.preventDefault();
                        open(`${media.embedUrl}${media.embedUrl.includes("?") ? "&" : "?"}autoplay=1`);
                      }}
                    >
                      <span role="img" aria-label={label} className="absolute inset-0 bg-cover bg-center transition-transform duration-300 group-hover:scale-105" style={{ backgroundImage: `url('${image}')` }} />
                      <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                      <span className="absolute inset-x-4 bottom-3 text-sm font-bold leading-relaxed text-white">{label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </section>

      <VideoModal embed={embed} onClose={close} />
    </div>
  );
}
