import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { albumScore } from "@/components/AlbumScore";
import { ScoreStack } from "@/components/ScoreBadge";
import { isFinished, scoredCount, type LibraryAlbum, type LibraryScope, type LibraryView } from "@/lib/library";
import { scoreTier } from "@/lib/scoreTier";
import { cn } from "@/lib/utils";
import { TrackBars } from "./TrackBars";

/** The number beside an album and the few words under it. `plain`: the words only repeat the number. */
function verdict(a: LibraryAlbum, scope: LibraryScope, showSplit: boolean) {
  const friends = scope === "friends" ? a.friends : null;
  const value = friends ? friends.score : (a.mine?.score ?? null);
  const settled = friends ? friends.finished : isFinished(a);
  const split = showSplit && a.apart != null;
  const note =
    split ? `${albumScore(a.apart!)} apart`
    : friends ? friends.who
    : value == null ? "Not scored"
    : settled ? scoreTier(value)
    : `${scoredCount(a)} of ${a.tracks.length}`;
  return { value, settled, note, plain: settled && !split && !friends };
}

const tracks = (a: LibraryAlbum) => `${a.tracks.length} track${a.tracks.length === 1 ? "" : "s"}`;

/** On the Friends tab the number is theirs, so your side is said in words. */
function yourSide(a: LibraryAlbum): string {
  if (a.mine?.score == null) return "You haven’t scored it";
  return isFinished(a) ? `You gave it ${albumScore(a.mine.score)}` : `You’ve scored ${scoredCount(a)} of ${a.tracks.length}`;
}

export function LibraryItem({ album, view, scope, showSplit, priority, onArtistPage }: {
  album: LibraryAlbum;
  view: LibraryView;
  scope: LibraryScope;
  showSplit: boolean;
  priority: boolean;
  /** Large view only: the year instead of the artist, and which friends have scored it. */
  onArtistPage?: { scoredBy: string | null };
}) {
  const { value, settled, note, plain } = verdict(album, scope, showSplit);
  const href = `/album/${album.id}`;
  // A hairline, so a white cover still has an edge on a white page.
  const cover = "aspect-square outline-[0.5px] -outline-offset-[0.5px] outline-ink/10";

  if (view === "covers") {
    const label = [`${album.title} by ${album.artist}`, value != null ? albumScore(value) : null, note].filter(Boolean).join(", ");
    return (
      <Link href={href} title={label} className="block rounded-cover transition-opacity hover:opacity-80">
        <CoverImage url={album.cover} alt={label} sizes={COVER_SIZES.wall} priority={priority} className={cn(cover, "w-full rounded-cover")} />
      </Link>
    );
  }

  const unscored = value == null;

  // The bars sit outside the link, so touching them shows a track instead of opening the album.
  if (view === "list") {
    return (
      <div className="relative flex min-h-[4.25rem] items-center gap-3 px-4 py-2 transition-colors hover:bg-ivory sm:gap-5">
        <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 rounded-thumb after:absolute after:inset-0">
          <CoverImage url={album.cover} alt="" sizes={COVER_SIZES.thumb} priority={priority} className={cn(cover, "w-12 shrink-0")} />
          <span className="min-w-0 flex-1">
            <span title={album.title} className="album-name line-clamp-2 break-words sm:line-clamp-1">{album.title}</span>
            <span className="block truncate text-sm text-muted">{album.artist}</span>
          </span>
          <span className="hidden w-12 shrink-0 text-sm text-muted tabular-nums md:block">{album.year}</span>
        </Link>
        <div className="relative hidden w-40 shrink-0 text-sm text-muted sm:block lg:w-56">
          {scope === "friends" ? yourSide(album) : <TrackBars album={album} />}
        </div>
        <ScoreStack score={value} settled={settled} note={note} className="max-w-28 min-w-14 [&>*]:truncate" />
      </div>
    );
  }

  return (
    <div className="group flex h-full flex-col">
      <Link href={href} className="block flex-1 rounded-cover">
        <CoverImage url={album.cover} alt="" sizes={COVER_SIZES.tile} priority={priority} className={cn(cover, "w-full transition-opacity group-hover:opacity-90 lg:shadow-[0_4px_16px_rgb(0_0_0/0.14)]")} />
        <span className="flex justify-between gap-2 pt-2.5">
          <span title={album.title} className="album-name line-clamp-2 min-w-0 text-[1rem] leading-5 break-words sm:line-clamp-1 lg:text-sm">{album.title}</span>
          {unscored ? null : <ScoreStack score={value} settled={settled} className="-mt-px" />}
        </span>
        <span className={cn("flex items-baseline justify-between gap-2 text-muted", onArtistPage && "flex-wrap gap-y-0")}>
          <span className="min-w-0 truncate text-sm lg:text-xs">{onArtistPage ? (album.year ?? "No year") : album.artist}</span>
          {/* The word for a finished score waits for a wider screen. */}
          {unscored ? null : <span className={cn("max-w-24 shrink-0 truncate text-xs tabular-nums", plain && "max-sm:sr-only")}>{note}</span>}
        </span>
        {scope === "friends" ? (
          <span className="mt-1 block truncate text-xs text-muted">{yourSide(album)}</span>
        ) : unscored ? (
          <span className="mt-1 block truncate text-xs text-muted">{album.tracks.length ? `${note}, ${tracks(album)}` : "No tracks yet"}</span>
        ) : null}
        {onArtistPage?.scoredBy ? <span className="mt-1 block text-xs break-words text-muted">{onArtistPage.scoredBy}</span> : null}
      </Link>
      {scope === "friends" || unscored ? null : <TrackBars album={album} className="pt-2" />}
    </div>
  );
}
