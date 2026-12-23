"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSongRating } from "@/app/actions/songs";
import { CoverImage } from "@/components/CoverImage";
import { ScoreStack } from "@/components/ScoreBadge";
import { IconChevronDown, IconTrash } from "@/components/icons";
import type { ReplayValue } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ScoreDial } from "./ScoreDial";
import { REPLAY_VALUES, type EditableSong } from "./types";

type Entry = { rating: number | null; replayValue: ReplayValue | null; notes: string };

const same = (a: Entry, b: Entry) => a.rating === b.rating && a.replayValue === b.replayValue && a.notes === b.notes;

/**
 * One song's score. A new song opens ready to score and saves on the button; a saved
 * one is a row that opens in place and saves by itself.
 */
export function SongRatingEditor({
  song,
  isNew = false,
  onCancel,
  onRemove,
}: {
  song: EditableSong;
  isNew?: boolean;
  onCancel?: () => void;
  onRemove?: (song: EditableSong) => Promise<{ ok: true } | { ok: false; error: string }>;
}) {
  const router = useRouter();
  const [entry, setEntry] = useState<Entry>({ rating: song.rating, replayValue: song.replayValue, notes: song.notes ?? "" });
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [expanded, setExpanded] = useState(isNew);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [pending, startTransition] = useTransition();
  const saved = useRef(entry);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waiting = useRef<(() => void) | null>(null);

  // A score still waiting to be saved goes out when the page is left.
  useEffect(() => () => waiting.current?.(), []);

  function save(next: Entry) {
    if (timer.current) clearTimeout(timer.current);
    waiting.current = null;
    if (next.rating == null) {
      setMessage({ text: "Choose a score first.", bad: true });
      return;
    }
    if (!isNew && same(next, saved.current)) return;
    const { rating } = next;
    setMessage(null);
    startTransition(async () => {
      let result: Awaited<ReturnType<typeof saveSongRating>>;
      try {
        result = await saveSongRating({
          songId: song.songId,
          appleTrackId: song.appleTrackId,
          spotifyTrackId: song.spotifyTrackId,
          rating,
          replayValue: next.replayValue,
          notes: next.notes || null,
        });
      } catch {
        result = { ok: false, error: "That didn’t save. Check your connection and try again." };
      }
      if (!result.ok) {
        setMessage({ text: result.error, bad: true });
        return;
      }
      saved.current = next;
      setMessage({ text: "Saved" });
      if (isNew) onCancel?.();
      router.refresh();
    });
  }

  /** Quick taps on plus and minus become one save, with the last number. */
  function saveSoon(next: Entry) {
    if (timer.current) clearTimeout(timer.current);
    waiting.current = () => save(next);
    timer.current = setTimeout(() => save(next), 500);
  }

  function change(changes: Partial<Entry>, when: "now" | "soon" | "later") {
    const next = { ...entry, ...changes };
    setEntry(next);
    if (message?.bad) setMessage(null);
    if (isNew || when === "later") return;
    if (when === "now") save(next);
    else saveSoon(next);
  }

  function remove() {
    if (!song.songId || !onRemove) return;
    setMessage(null);
    startTransition(async () => {
      const result = await onRemove(song);
      if (!result.ok) {
        setMessage({ text: result.error, bad: true });
        return;
      }
      setConfirmingRemove(false);
    });
  }

  const { rating, replayValue, notes } = entry;
  const details = `song-details-${song.trackKey}`;
  const quiet = [replayValue ? `${replayValue} replay` : null, notes || null].filter(Boolean).join(", ");
  const status = (
    <span role="status" aria-live="polite" className={cn("text-sm", message?.bad ? "text-danger" : "text-muted")}>
      {pending ? "Saving…" : (message?.text ?? (isNew ? "" : "Saves by itself"))}
    </span>
  );

  const editor = (
    <div id={details} className="animate-context-in mx-auto max-w-md space-y-5">
      <ScoreDial
        id={`song-score-${song.trackKey}`}
        label={song.title}
        score={rating}
        onScore={(score, settled) => change({ rating: score }, settled ? "soon" : "later")}
      />

      <div className="list-group bg-ivory [--row-inset:1rem]">
        <label className="form-row">
          <span className="form-label">Replay Value</span>
          <select
            value={replayValue ?? ""}
            onChange={(event) => change({ replayValue: (event.target.value || null) as ReplayValue | null }, "soon")}
            className="form-value"
          >
            <option value="">None</option>
            {REPLAY_VALUES.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        {/* The hairline needs a box: a text area can't draw one itself. */}
        <div>
          <textarea
            name={`notes-${song.trackKey}`}
            value={notes}
            onChange={(event) => change({ notes: event.target.value }, "later")}
            onBlur={() => !isNew && save(entry)}
            maxLength={1000}
            rows={2}
            autoComplete="off"
            aria-label="Listening note"
            placeholder="Listening note: a lyric, feeling, or moment…"
            className="form-area"
          />
        </div>
      </div>

      {isNew ? (
        <div className="space-y-1 text-center">
          <button type="button" onClick={() => save(entry)} disabled={pending || rating == null} className="btn btn-lg btn-primary w-full">
            {pending ? "Saving…" : "Save Score"}
          </button>
          {status}
        </div>
      ) : (
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2">
          {confirmingRemove ? (
            <div role="group" aria-label={`Confirm removal of ${song.title}`} className="song-remove-confirm flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-ink">Remove this rating?</span>
              <button type="button" onClick={() => setConfirmingRemove(false)} disabled={pending} className="btn btn-outline">Keep</button>
              <button type="button" onClick={remove} disabled={pending} className="btn btn-danger">
                {pending ? "Removing…" : "Remove"}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirmingRemove(true)} disabled={pending} className="btn btn-danger -ml-3 px-3">
              <IconTrash size={16} /> Remove Rating
            </button>
          )}
          {status}
        </div>
      )}

      {song.listenUrl ? (
        <p className="text-center">
          <a href={song.listenUrl} target="_blank" rel="noreferrer" className="btn btn-ghost">Open in {song.listenLabel ?? "Player"}</a>
        </p>
      ) : null}
    </div>
  );

  if (isNew) {
    return (
      <article aria-label={`Score ${song.title}`} className="card space-y-5">
        <div className="text-center">
          <div className="flex justify-end">
            <button type="button" onClick={onCancel} disabled={pending} className="btn btn-ghost -mt-1 -mr-2">Cancel</button>
          </div>
          <CoverImage url={song.coverUrl} alt="" className="mx-auto -mt-6 size-24 rounded-cover" />
          <h2 className="mt-3 section-title text-balance break-words">{song.title}</h2>
          <p className="text-sm text-muted">{[song.artist, song.albumTitle].filter(Boolean).join(", ")}</p>
        </div>
        {editor}
      </article>
    );
  }

  return (
    <article>
      <h2>
        <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded} aria-controls={details} className="list-row">
          <CoverImage url={song.coverUrl} alt="" className="size-12 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className={cn("block text-base font-semibold lg:text-sm", !expanded && "truncate")}>{song.title}</span>
            <span className={cn("block text-sm text-muted lg:text-xs", !expanded && "truncate")}>
              {expanded && song.albumTitle ? `${song.artist}, ${song.albumTitle}` : song.artist}
            </span>
            {!expanded && quiet ? <span className="block truncate text-xs text-muted">{quiet}</span> : null}
          </span>
          {/* Open, the big number says it. */}
          {expanded ? null : <ScoreStack score={rating} exact />}
          <IconChevronDown size={18} className={cn("shrink-0 text-muted transition-transform motion-reduce:transition-none", expanded && "rotate-180")} />
        </button>
      </h2>
      {expanded ? <div className="px-4 pt-3 pb-4">{editor}</div> : null}
    </article>
  );
}
