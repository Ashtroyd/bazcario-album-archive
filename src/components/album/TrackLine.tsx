import { memo } from "react";
import { albumScore } from "@/components/AlbumScore";
import type { AlbumFriend } from "@/lib/album-page-data";
import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";
import { FriendStrip } from "./FriendStrip";
import type { SheetTrack, TrackEntry } from "./types";

/** Friends get a column each on wide screens, up to this many. */
export const MAX_COLUMNS = 5;

/** One track in the list. Tapping it opens the scoring sheet. */
export const TrackLine = memo(function TrackLine({ track, entry, friends, showing, scaleFrom, revealed, best, onOpen }: {
  track: SheetTrack;
  entry: TrackEntry;
  friends: AlbumFriend[];
  /** False while no friend's score shows on any track: their columns are left out. */
  showing: boolean;
  scaleFrom: number;
  /** False while friends' scores for this track are kept back. */
  revealed: boolean;
  best: boolean;
  onOpen: (id: string) => void;
}) {
  const shown = revealed ? friends.filter((f) => f.scores[track.id] != null) : [];
  const columns = friends.length <= MAX_COLUMNS;
  const mean = shown.length ? shown.reduce((n, f) => n + f.scores[track.id], 0) / shown.length : null;
  const extra = track.comments.length ? `${track.comments.length} comment${track.comments.length === 1 ? "" : "s"}` : entry.notes ? "note" : "";

  return (
    <li id={`track-${track.id}`}>
      <button type="button" aria-haspopup="dialog" onClick={() => onOpen(track.id)} className="album-row relative min-h-[3.25rem] w-full cursor-pointer text-left text-base transition-colors hover:bg-ivory dense:min-h-10 dense:text-sm">
        <span className="text-sm text-muted tabular-nums dense:text-xs"><span className="sr-only">Track </span>{track.order}<span className="sr-only">, </span></span>
        <span className={cn("flex min-w-0 items-baseline gap-2", shown.length === 0 && friends.length > 0 && "max-md:col-span-2")}>
          <span className={cn("truncate text-ink", best && "font-semibold")}>{track.name}</span>
          <span className="sr-only">, </span>
          {extra ? <span className="shrink-0 text-xs text-muted">{extra}<span className="sr-only">, </span></span> : null}
        </span>
        <span className={cn("album-strip", shown.length === 0 && "max-md:hidden", (columns || !showing) && "md:hidden")}>
          {shown.length > 0 ? <FriendStrip mine={entry.rating} theirs={shown.map((f) => f.scores[track.id])} from={scaleFrom} /> : null}
        </span>
        <span className={cn("text-right tabular-nums", entry.rating == null ? "text-muted" : "font-bold text-ink")}>
          {entry.rating == null ? <><span aria-hidden="true">–</span><span className="sr-only">not scored</span></> : <><span className="sr-only">you </span>{trackScore(entry.rating)}</>}
          {/* The columns are only numbers, and phones show dots instead. */}
          {shown.length > 0 ? <span className="sr-only">{shown.map((f) => `, ${f.name} ${trackScore(f.scores[track.id])}`).join("")}</span> : null}
        </span>
        {showing && columns
          ? friends.map((f) => {
              const theirs = revealed ? f.scores[track.id] : undefined;
              const far = theirs != null && entry.rating != null && Math.abs(theirs - entry.rating) >= 3;
              return (
                <span key={f.id} aria-hidden="true" className="hidden text-right text-muted tabular-nums md:block">
                  {theirs == null ? "" : <span className={cn(far && "-mr-2 rounded-[0.625rem] bg-ivory px-2 py-1 font-semibold text-ink")}>{trackScore(theirs)}</span>}
                </span>
              );
            })
          : null}
        {showing && friends.length > 1 ? <span aria-hidden="true" className="hidden text-right text-muted tabular-nums md:block">{mean == null ? "" : albumScore(mean)}</span> : null}
      </button>
    </li>
  );
});
