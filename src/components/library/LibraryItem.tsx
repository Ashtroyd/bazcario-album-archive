import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { isFinished, scoredCount, type LibraryAlbum, type LibraryScope, type LibraryView } from "@/lib/library";
import { scoreTier } from "@/lib/scoreTier";
import { cn, formatScore } from "@/lib/utils";
import { TrackBars } from "./TrackBars";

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
    : `${scoredCount(a)} of ${a.tracks.length}`;
  return { value, settled, note };
}

const tracks = (a: LibraryAlbum) => `${a.tracks.length} track${a.tracks.length === 1 ? "" : "s"}`;

/** On the Friends tab the number is theirs, so your side is said in words. */
function yourSide(a: LibraryAlbum): string {
  if (a.mine?.score == null) return "You haven’t scored it";
  return isFinished(a) ? `You gave it ${formatScore(a.mine.score)}` : `You’ve scored ${scoredCount(a)} of ${a.tracks.length}`;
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
  const number = (
    <span className={cn("font-serif text-2xl leading-6 font-extrabold tabular-nums", settled ? "text-ink" : "text-muted")}>{formatScore(value)}</span>
  );
  const hover = "decoration-2 underline-offset-4 group-hover:underline";

  // The bars sit outside the link, so touching them shows a track instead of opening the album.
  if (view === "list") {
    return (
      <div className="group flex items-center gap-3 py-2 sm:gap-5">
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 sm:gap-5">
          <CoverImage url={album.cover} alt="" sizes={COVER_SIZES.thumb} priority={priority} className={cn(cover, "w-14 shrink-0")} />
          <span className="min-w-0 flex-1">
            <span className={cn("album-name line-clamp-2 leading-5 break-words sm:line-clamp-1", hover)}>{album.title}</span>
            <span className="block truncate text-sm text-muted">{album.artist}</span>
          </span>
          <span className="hidden w-12 shrink-0 text-sm text-muted tabular-nums md:block">{album.year}</span>
        </Link>
        <div className="hidden w-56 shrink-0 text-sm text-muted sm:block">
          {scope === "friends" ? yourSide(album) : <TrackBars album={album} />}
        </div>
        <Link href={href} tabIndex={-1} aria-hidden="true" className="w-20 shrink-0 text-right text-sm text-muted">
          {unscored ? null : <span className="block">{number}</span>}
          <span className="block truncate">{note}</span>
        </Link>
      </div>
    );
  }

  // On phones the title gets the full width of the cover; from 640px the score moves up beside it.
  return (
    <div className="group flex h-full flex-col">
      <Link href={href} className="block flex-1">
        <CoverImage url={album.cover} alt="" sizes={COVER_SIZES.tile} priority={priority} className={cn(cover, "w-full")} />
        <span className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 pt-2.5">
          <span title={album.title} className={cn("album-name leading-5 max-sm:col-span-2 max-sm:line-clamp-2 max-sm:break-words sm:truncate sm:leading-6", unscored && "col-span-2", hover)}>{album.title}</span>
          {unscored ? null : <span className="text-right max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-2 max-sm:self-center">{number}</span>}
          <span className={cn("truncate text-sm text-muted max-sm:col-start-1 max-sm:row-start-2", unscored && "col-span-2")}>{album.artist}</span>
          {unscored ? null : <span className="max-w-24 truncate text-sm text-muted max-sm:col-start-1 max-sm:row-start-3 max-sm:max-w-none sm:text-right">{note}</span>}
        </span>
        {scope === "friends" ? (
          <span className="mt-1 block truncate text-sm text-body">{yourSide(album)}</span>
        ) : unscored ? (
          <span className="mt-1 block truncate text-sm text-body">{album.tracks.length ? `${note}, ${tracks(album)}` : "No tracks yet"}</span>
        ) : null}
      </Link>
      {scope === "friends" || unscored ? null : <TrackBars album={album} className="pt-2" />}
    </div>
  );
}
