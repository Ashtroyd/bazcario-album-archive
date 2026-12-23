import type { CSSProperties } from "react";
import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { isFinished, scoredCount, type LibraryAlbum, type LibraryScope, type LibraryView } from "@/lib/library";
import { scoreTier } from "@/lib/scoreTier";
import { cn, formatScore } from "@/lib/utils";

/** The number beside an album and the few words under it. */
function verdict(a: LibraryAlbum, scope: LibraryScope, showSplit: boolean) {
  const friends = scope === "friends" ? a.friends : null;
  const value = friends ? friends.score : (a.mine?.score ?? null);
  const settled = friends ? friends.finished : isFinished(a);
  const note =
    showSplit && a.apart != null ? `${formatScore(a.apart)} apart`
    : friends ? friends.who
    : value == null ? "Not scored"
    : settled ? scoreTier(value)
    : `${scoredCount(a)} of ${a.scores.length}`;
  return { value, settled, note };
}

/** One bar per track in running order, in the cover's colour. Unscored tracks are stubs, so it also shows progress. */
function TrackBars({ album, className }: { album: LibraryAlbum; className?: string }) {
  const bar = (i: number, height: number) => `M${i * 10 + 0.7} ${100 - height}h8.6v${height}h-8.6z`;
  return (
    <svg
      viewBox={`0 0 ${Math.max(1, album.scores.length) * 10} 100`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={cn("track-bars block w-full", className)}
      style={{ "--hue": album.hue, "--tint": album.tint } as CSSProperties}
    >
      <path className="fill-line-strong" d={album.scores.map((s, i) => (s == null ? bar(i, 7) : "")).join("")} />
      <path fill="currentColor" d={album.scores.map((s, i) => (s == null ? "" : bar(i, Math.max(7, s * 10)))).join("")} />
    </svg>
  );
}

const tracks = (a: LibraryAlbum) => `${a.scores.length} track${a.scores.length === 1 ? "" : "s"}`;

/** On the Friends tab the number is theirs, so your side is said in words. */
function yourSide(a: LibraryAlbum): string {
  if (a.mine?.score == null) return "You haven’t scored it";
  return isFinished(a) ? `You gave it ${formatScore(a.mine.score)}` : `You’ve scored ${scoredCount(a)} of ${a.scores.length}`;
}

export function LibraryItem({ album, view, scope, showSplit, priority }: {
  album: LibraryAlbum;
  view: LibraryView;
  scope: LibraryScope;
  showSplit: boolean;
  priority: boolean;
}) {
  const { value, settled, note } = verdict(album, scope, showSplit);
  const href = `/album/${album.id}`;
  const cover = "aspect-square outline outline-1 -outline-offset-1 outline-ink/10";

  if (view === "covers") {
    const label = [`${album.title} by ${album.artist}`, value != null ? formatScore(value) : null, note].filter(Boolean).join(", ");
    return (
      <Link href={href} title={label} className="block transition-opacity hover:opacity-80">
        <CoverImage url={album.cover} alt={label} sizes={COVER_SIZES.wall} priority={priority} className={cn(cover, "w-full")} />
      </Link>
    );
  }

  const unscored = value == null;
  const score = (
    <span className="shrink-0 text-right">
      <span className={cn("block h-6 font-serif text-2xl leading-6 font-extrabold tabular-nums", settled ? "text-ink" : "text-muted")}>
        {formatScore(value)}
      </span>
      <span className="block max-w-24 truncate text-sm text-muted">{note}</span>
    </span>
  );
  const name = (
    <span className="min-w-0 flex-1">
      <span className="block truncate leading-6 font-semibold text-ink decoration-2 underline-offset-4 group-hover:underline">{album.title}</span>
      <span className="block truncate text-sm text-muted">{album.artist}</span>
    </span>
  );

  if (view === "list") {
    return (
      <Link href={href} className="group flex items-center gap-3 py-2 sm:gap-5">
        <CoverImage url={album.cover} alt="" sizes={COVER_SIZES.thumb} priority={priority} className={cn(cover, "w-14 shrink-0")} />
        {name}
        <span className="hidden w-12 shrink-0 text-sm text-muted tabular-nums md:block">{album.year}</span>
        <span className="hidden w-56 shrink-0 text-sm text-muted sm:block">
          {scope === "friends" ? yourSide(album) : <TrackBars album={album} className="h-7" />}
        </span>
        <span className="w-20 shrink-0">{unscored ? <span className="block text-right text-sm text-muted">{note}</span> : score}</span>
      </Link>
    );
  }

  return (
    <Link href={href} className="group block">
      <CoverImage url={album.cover} alt="" sizes={COVER_SIZES.tile} priority={priority} className={cn(cover, "w-full")} />
      <span className="flex justify-between gap-3 pt-2.5">
        {name}
        {unscored ? null : score}
      </span>
      {scope === "friends" ? (
        <span className="mt-1 block truncate text-sm text-body">{yourSide(album)}</span>
      ) : unscored ? (
        <span className="mt-1 block truncate text-sm text-body">{album.scores.length ? `${note}, ${tracks(album)}` : "No tracks yet"}</span>
      ) : (
        <TrackBars album={album} className="mt-2 h-7" />
      )}
    </Link>
  );
}
