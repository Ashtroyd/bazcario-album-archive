"use client";

import { useState } from "react";
import type { AlbumFriend } from "@/lib/album-page-data";
import { listNames, trackScore } from "@/lib/albumStory";
import { earlierScores } from "@/lib/earlierScores";
import { REPLAY_VALUES } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { FriendStrip } from "./FriendStrip";
import { ScorePad } from "./ScorePad";
import { TrackComments } from "./TrackComments";
import type { SheetTrack, TrackEntry, Viewer } from "./types";

/** Friends get a column each on wide screens, up to this many. */
export const MAX_COLUMNS = 5;

export function TrackLine({
  track,
  entry,
  friends,
  average,
  scaleFrom,
  revealed,
  best,
  open,
  byKeyboard,
  onToggle,
  onScore,
  onNext,
  onClear,
  onDetails,
  viewer,
  revalidate,
}: {
  track: SheetTrack;
  entry: TrackEntry;
  friends: AlbumFriend[];
  /** Show the friends' average column. */
  average: boolean;
  scaleFrom: number;
  /** False while friends' scores for this track are kept back. */
  revealed: boolean;
  best: boolean;
  open: boolean;
  byKeyboard: boolean;
  onToggle: () => void;
  onScore: (score: number, done: boolean) => void;
  onNext: () => void;
  onClear: () => void;
  onDetails: (change: Partial<TrackEntry>) => void;
  viewer: Viewer;
  revalidate: string;
}) {
  const heard = friends.filter((f) => f.scores[track.id] != null);
  const shown = revealed ? heard : [];
  const columns = friends.length <= MAX_COLUMNS;
  const mean = shown.length ? shown.reduce((n, f) => n + f.scores[track.id], 0) / shown.length : null;
  const label = [
    `Track ${track.order}, ${track.name}`,
    entry.rating == null ? "not scored" : `you ${trackScore(entry.rating)}`,
    ...shown.map((f) => `${f.name} ${trackScore(f.scores[track.id])}`),
  ].join(", ");
  const before = open ? earlierScores(track.earlier, entry.rating) : [];
  const panel = `track-panel-${track.id}`;

  return (
    <li
      id={`track-${track.id}`}
      className={cn("scroll-mt-20 border-line sm:border-b", open && "-mx-4 bg-ivory px-4 sm:mx-0 sm:px-0")}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        aria-label={label}
        onClick={onToggle}
        className={cn("album-row min-h-12 w-full text-left sm:min-h-11", !open && "sm:hover:bg-ivory", open && "sm:pr-0")}
      >
        <span className="text-[13px] text-muted tabular-nums">{track.order}</span>
        <span className={cn("flex min-w-0 items-baseline gap-2", shown.length === 0 && friends.length > 0 && "max-md:col-span-2")}>
          <span className={cn("text-ink", open ? "py-2 leading-5 break-words" : "truncate", best || open ? "font-bold" : "font-medium")}>{track.name}</span>
          {track.comments.length || entry.notes ? (
            <span className="shrink-0 text-xs text-muted">
              {track.comments.length ? `${track.comments.length} comment${track.comments.length === 1 ? "" : "s"}` : "note"}
            </span>
          ) : null}
        </span>
        <span className={cn("album-strip", shown.length === 0 && "max-md:hidden", columns && "md:hidden")}>
          {shown.length > 0 ? <FriendStrip mine={entry.rating} theirs={shown.map((f) => f.scores[track.id])} from={scaleFrom} /> : null}
        </span>
        <span className="text-right font-serif text-lg font-bold text-ink tabular-nums sm:pr-3">
          {entry.rating == null ? "" : trackScore(entry.rating)}
        </span>
        {columns
          ? friends.map((f) => {
              const theirs = revealed ? f.scores[track.id] : undefined;
              const far = theirs != null && entry.rating != null && Math.abs(theirs - entry.rating) >= 3;
              return (
                <span key={f.id} className={cn("hidden self-stretch items-center justify-end pr-3 text-body tabular-nums md:flex", far && "bg-ivory font-bold text-ink")}>
                  {theirs == null ? "" : trackScore(theirs)}
                </span>
              );
            })
          : null}
        {average ? <span className="hidden pr-3 text-right text-ink tabular-nums md:block">{mean == null ? "" : mean.toFixed(1)}</span> : null}
      </button>

      {open ? (
        <div id={panel} className="space-y-3 pb-4 sm:px-3">
          <ScorePad key={track.id} trackName={track.name} score={entry.rating} onScore={onScore} onNext={onNext} autoFocus={byKeyboard} />
          {heard.length > 0 ? (
            <p className={cn("text-sm text-body", revealed && columns && "md:hidden")}>
              {revealed
                ? heard.map((f) => `${f.name} ${trackScore(f.scores[track.id])}`).join(", ")
                : `${heard.length === 1 ? heard[0].name : `${heard.length} friends`} scored this. Score it to see ${heard.length === 1 ? "their score" : "theirs"}.`}
            </p>
          ) : null}
          {before.length > 0 ? (
            <p className="text-sm text-body">
              Earlier you gave it {listNames(before.map((s) => `${trackScore(s.score)} on ${formatDate(s.scoredAt)}`))}.
            </p>
          ) : null}
          <TrackExtras key={`extras-${track.id}`} track={track} entry={entry} onDetails={onDetails} onClear={onClear} viewer={viewer} revalidate={revalidate} />
        </div>
      ) : null}
    </li>
  );
}

/** Replay value, a note and comments: tucked away, because most scores don't need them. */
function TrackExtras({
  track,
  entry,
  onDetails,
  onClear,
  viewer,
  revalidate,
}: {
  track: SheetTrack;
  entry: TrackEntry;
  onDetails: (change: Partial<TrackEntry>) => void;
  onClear: () => void;
  viewer: Viewer;
  revalidate: string;
}) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState(entry.notes);
  const scored = entry.rating != null;
  const summary = listNames([entry.replay ? `${entry.replay.toLowerCase()} replay` : "", entry.notes ? "a note" : ""].filter(Boolean));
  const link = "min-h-11 text-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current sm:min-h-9";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className={link}>
          {scored ? "Note, replay and comments" : "Comments"}
        </button>
        {scored ? (
          <button type="button" onClick={onClear} className={link}>
            Clear score
          </button>
        ) : null}
        {!open && summary ? <span className="text-sm text-muted">Has {summary}</span> : null}
      </div>
      {open ? (
        <div className="space-y-4 pb-1">
          {scored ? (
            <>
              <fieldset>
                <legend className="label">Would you replay it?</legend>
                <div className="grid max-w-md grid-cols-4 gap-1.5">
                  {REPLAY_VALUES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={entry.replay === value}
                      onClick={() => onDetails({ replay: entry.replay === value ? null : value })}
                      className={cn("min-h-11 px-1 text-sm font-medium sm:min-h-10", entry.replay === value ? "bg-accent-strong text-white" : "bg-surface text-ink hover:bg-paper")}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="block max-w-md">
                <span className="label">Listening note</span>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => onDetails({ notes: notes.trim() })}
                  placeholder="A lyric, feeling or moment"
                  autoComplete="off"
                  className="input"
                />
              </label>
            </>
          ) : null}
          <TrackComments trackId={track.id} trackName={track.name} comments={track.comments} viewer={viewer} revalidate={revalidate} />
        </div>
      ) : null}
    </div>
  );
}
