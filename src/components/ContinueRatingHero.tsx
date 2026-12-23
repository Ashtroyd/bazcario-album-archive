import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { albumScore } from "@/components/AlbumScore";
import { panelColors } from "@/lib/coverColors";
import type { Album } from "@/lib/types";

export type ContinueAlbum = {
  album: Album;
  score: number | null;
  ratedTracks: number;
  totalTracks: number;
  nextTrack: { id: string; name: string; order: number } | null;
};

/** The album you're part-way through, in its cover's own colour. */
export function ContinueRatingHero({ item }: { item: ContinueAlbum | null }) {
  if (!item) return <StartListening />;
  const { bg, text, muted, accent } = panelColors(item.album.cover_colors, { bg: "#34302c", accent: "#df8a69" });
  const { album, nextTrack } = item;

  return (
    <section
      aria-labelledby="continue-album"
      className="dashboard-hero flex h-full flex-col justify-between gap-4 rounded-hero p-4.5 sm:p-5"
      style={{ background: bg, color: text }}
    >
      {/* Very large text wraps under the cover. */}
      <div className="flex flex-wrap items-center gap-4 sm:gap-5">
        <CoverImage
          sizes={COVER_SIZES.compact}
          url={album.cover_image_url}
          alt={`${album.title} cover`}
          priority
          className="aspect-square w-28 shrink-0 sm:w-40"
        />
        <div className="min-w-[min(100%,9rem)] flex-1">
          <p className="text-sm" style={{ color: muted }}>Continue Scoring</p>
          <h2
            id="continue-album"
            title={album.title}
            className="mt-0.5 line-clamp-3 text-2xl leading-[1.15] font-bold tracking-[-0.02em] break-words sm:text-3xl sm:leading-[1.15]"
          >
            {album.title}
          </h2>
          <p className="mt-0.5 line-clamp-2 text-base" style={{ color: muted }}>{album.artist}</p>
          {nextTrack ? (
            <p className="mt-2 truncate text-sm max-sm:hidden" style={{ color: muted }}>Next: {nextTrack.name}</p>
          ) : null}
        </div>
      </div>

      <div>
        <div
          role="progressbar"
          aria-label="Tracks scored"
          aria-valuemin={0}
          aria-valuemax={item.totalTracks}
          aria-valuenow={item.ratedTracks}
          aria-valuetext={`${item.ratedTracks} of ${item.totalTracks} tracks`}
          className="h-1.5 overflow-hidden rounded-full"
          style={{ backgroundColor: `color-mix(in srgb, ${text} 22%, transparent)` }}
        >
          <div className="h-full rounded-full" style={{ width: `${(item.ratedTracks / item.totalTracks) * 100}%`, backgroundColor: accent }} />
        </div>
        <p className="mt-2 flex justify-between gap-3 text-sm tabular-nums" style={{ color: muted }}>
          <span>{item.ratedTracks} of {item.totalTracks} tracks</span>
          {item.score != null ? <span>{albumScore(item.score)} so far</span> : null}
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <Link
          href={`/album/${album.id}${nextTrack ? `#track-${nextTrack.id}` : ""}`}
          className="btn min-h-[3.125rem]! flex-1 text-base! hover:opacity-90"
          style={{ backgroundColor: text, color: bg }}
        >
          {nextTrack ? `${item.ratedTracks > 0 ? "Resume" : "Start"} at Track ${nextTrack.order}` : "Resume Scoring"}
        </Link>
        {/* On phones the round Add button is always in reach. */}
        <Link
          href="/album/new"
          className="btn min-h-[3.125rem]! text-base! hover:opacity-90 max-sm:hidden"
          style={{ backgroundColor: `color-mix(in srgb, ${text} 16%, ${bg})`, color: text }}
        >
          Add Another
        </Link>
      </div>
    </section>
  );
}

function StartListening() {
  return (
    <section aria-labelledby="start-listening" className="dashboard-hero flex h-full flex-col justify-center rounded-hero bg-surface p-5 sm:p-7">
      <h2 id="start-listening" className="text-3xl font-bold tracking-[-0.025em] text-balance text-ink">Start Your Next Album</h2>
      <p className="mt-2 max-w-lg text-base text-pretty text-muted">
        Add an album to score it track by track, or score a single song while it’s still in your head.
      </p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <Link href="/album/new" className="btn btn-lg btn-primary max-sm:flex-1">Add Album</Link>
        <Link href="/songs" className="btn btn-lg btn-outline max-sm:flex-1">Score a Song</Link>
      </div>
    </section>
  );
}
