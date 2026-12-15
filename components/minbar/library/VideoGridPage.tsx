"use client";

import { useTranslations } from "next-intl";
import PageHero from "@/components/brand/PageHero";
import { describeVideoSource } from "@/lib/content/video-platform";
import VideoModal, { useVideoModal } from "@/components/minbar/library/VideoModal";
import type { LibraryVideo } from "@/lib/minbar/library-read";

/**
 * Grid of published videos for one video type (achievements or endorsements).
 *
 * A card with a playable source opens the overlay player; a middle-click or a
 * copied link still reaches the watch page. A card without a playable source
 * (a still with no video yet) is not a link and shows no play affordance.
 */
export default function VideoGridPage({ videos, title, lead }: { videos: readonly LibraryVideo[]; title: string; lead: string }) {
  const t = useTranslations("library");
  const { embed, open, close } = useVideoModal();

  return (
    <div className="bg-background">
      <PageHero eyebrow={t("videosEyebrow")} title={title} subtitle={lead} />

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        {videos.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">{t("noVideos")}</p>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => {
              const media = describeVideoSource({ youtubeId: video.youtubeId, url: video.url, startSeconds: video.startSeconds });
              const image = video.thumbnail || (media.youtubeId ? `https://i.ytimg.com/vi/${media.youtubeId}/hqdefault.jpg` : null);
              const playable = Boolean(media.embedUrl);
              const inner = (
                <>
                  <span
                    role="img"
                    aria-label={video.title}
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ backgroundImage: image ? `url('${image}')` : undefined }}
                  />
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                  {playable ? (
                    <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
                      <span className="grid h-12 w-12 place-items-center rounded-full border border-white/70 bg-black/50 text-white">
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </span>
                    </span>
                  ) : null}
                  <span className="absolute inset-x-4 bottom-3 text-base font-bold leading-relaxed text-white">{video.title}</span>
                </>
              );
              const frame = "relative block aspect-video overflow-hidden rounded-xl bg-navy shadow-md";

              if (playable) {
                return (
                  <li key={video.id}>
                    <a
                      href={media.watchUrl ?? media.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={frame}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                        event.preventDefault();
                        const src = media.directVideo
                          ? media.sourceUrl
                          : `${media.embedUrl ?? ""}${media.embedUrl?.includes("?") ? "&" : "?"}autoplay=1`;
                        open(src ?? "");
                      }}
                    >
                      {inner}
                    </a>
                  </li>
                );
              }
              return (
                <li key={video.id}>
                  <div className={frame}>{inner}</div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <VideoModal embed={embed} onClose={close} />
    </div>
  );
}
