"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { IconChevronDown, IconLock, IconPlus, IconX } from "@/components/icons";
import type { AlbumFriend } from "@/lib/album-page-data";
import { listNames, trackScore } from "@/lib/albumStory";
import { earlierScores } from "@/lib/earlierScores";
import { stepScore, typeScore } from "@/lib/scoreDraft";
import { cn, formatDate } from "@/lib/utils";
import { TrackExtras } from "./TrackExtras";
import type { SheetTrack, TrackEntry, Viewer } from "./types";
import { useBackToClose } from "./useBackToClose";
import { useSliderPress } from "./useSliderPress";

export type ScoreChange = Partial<TrackEntry>;

type Draft = {
  key: number;
  /** A score picked but not saved. Null when there's nothing to save. */
  score: number | null;
  typed: string;
  /** Null until the note is edited. */
  notes: string | null;
  extras: boolean;
  /** Read out for screen readers after a button press or a save. */
  said: string;
};
const blank = (key: number): Draft => ({ key, score: null, typed: "", notes: null, extras: false, said: "" });

/**
 * Scoring one track: a sheet from the bottom on phones, a panel in the middle on
 * computers. Nothing is saved until Save Score, Enter, or closing the sheet.
 */
export function ScoreSheet({ open, openKey, track, total, entry, friends, revealed, onShowAnyway, hasNext, onSave, onSaveAndMove, onNext, onClose, onClear, onDetails, viewer, revalidate, children }: {
  open: boolean;
  /** Changes each time a track opens, which starts the sheet afresh. */
  openKey: number;
  track: SheetTrack;
  total: number;
  entry: TrackEntry;
  friends: AlbumFriend[];
  /** False while friends' scores for this track are kept back. */
  revealed: boolean;
  /** Shows or hides them for this track alone. */
  onShowAnyway: () => void;
  /** False on the last track, where the button says Done. */
  hasNext: boolean;
  /** Answers true once the server has it. */
  onSave: (change: ScoreChange) => Promise<boolean>;
  /** Enter: save, then straight to the next track. */
  onSaveAndMove: (change: ScoreChange) => void;
  onNext: () => void;
  /** Closed another way; `change` is whatever hadn't been saved. */
  onClose: (change: ScoreChange) => void;
  onClear: () => void;
  onDetails: (change: ScoreChange) => void;
  viewer: Viewer;
  revalidate: string;
  /** Messages that have to show above the sheet. */
  children?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const main = useRef<HTMLButtonElement>(null);
  const drag = useRef<number | null>(null);
  /** When a score was last saved here: a double tap mustn't also press what replaces Save Score. */
  const savedAt = useRef(-Infinity);
  const [draft, setDraft] = useState(() => blank(openKey));
  if (draft.key !== openKey) setDraft(blank(openKey));
  const update = (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change }));

  useEffect(() => {
    const el = dialog.current!;
    if (open) {
      if (!el.open) el.showModal();
      sheet.current!.scrollTop = 0;
      slider.current?.focus({ preventScroll: true });
    } else if (el.open) el.close();
  }, [open, openKey]);

  const value = draft.score ?? entry.rating;
  // Clear switches Save Score off while it has the focus.
  useEffect(() => {
    const at = document.activeElement;
    if (open && value == null && (at === document.body || at === main.current)) slider.current?.focus({ preventScroll: true });
  }, [open, value]);
  const dirty = draft.score != null && draft.score !== entry.rating;
  const shown = value == null ? "–" : value === 10 ? "10" : trackScore(value);
  const heard = friends.filter((f) => f.scores[track.id] != null);
  const before = earlierScores(track.earlier, entry.rating);

  /** What hasn't been saved yet. */
  function unsaved(): ScoreChange {
    const change: ScoreChange = {};
    if (dirty) change.rating = draft.score;
    if (value != null && draft.notes != null && draft.notes.trim() !== entry.notes) change.notes = draft.notes.trim();
    return change;
  }
  function close() {
    if (open) onClose(unsaved());
  }
  useBackToClose(open, close);
  const press = useSliderPress({ score: draft.score, typed: draft.typed }, update);
  const step = (direction: 1 | -1) =>
    setDraft((d) => {
      const score = stepScore(d.score ?? entry.rating, direction);
      return { ...d, score, typed: "", said: trackScore(score) };
    });

  function save(at: number) {
    savedAt.current = at;
    const saving = `Saving ${shown}`;
    onSave(unsaved()).then((ok) => {
      // Unless another track, or something newer to say, has come up since. A failure has its own message.
      setDraft((d) => (d.key === openKey && d.said === saving ? { ...d, said: ok ? `Saved ${shown}` : "" } : d));
    });
    update({ score: null, typed: "", notes: null, said: saving });
  }
  /** Next, unless this press is the second half of a double one that saved. */
  const next = (at: number) => at - savedAt.current > 400 && onNext();

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || target.matches("input:not([type=range]), textarea, select")) return;
    const onSlider = target === slider.current;
    if (e.key === "Enter") {
      // On a button, Enter presses it.
      if (e.repeat || target.closest("button, a")) return;
      e.preventDefault();
      if (dirty) {
        savedAt.current = e.timeStamp;
        onSaveAndMove(unsaved());
      } else next(e.timeStamp);
    } else if (onSlider && /^Arrow/.test(e.key)) {
      e.preventDefault();
      step(e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : -1);
    } else {
      const typed = typeScore(draft.typed, e.key);
      if (!typed) return;
      e.preventDefault();
      update({ ...typed, said: typed.score == null ? "" : trackScore(typed.score) });
    }
  }

  // Pulling the top of the sheet down closes it, on phones.
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button") || !window.matchMedia("(max-width: 1023px)").matches) return;
    drag.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onPointerMove(e: PointerEvent) {
    if (drag.current == null) return;
    sheet.current!.style.transition = "none";
    sheet.current!.style.translate = `0 ${Math.max(0, e.clientY - drag.current)}px`;
  }
  function onPointerUp(e: PointerEvent) {
    if (drag.current == null) return;
    const far = e.type === "pointerup" && e.clientY - drag.current > 90;
    drag.current = null;
    sheet.current!.style.transition = "";
    sheet.current!.style.translate = "";
    if (far) close();
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`Score ${track.name}`}
      className="score-dialog"
      onCancel={(e) => {
        if (e.target !== dialog.current) return;
        e.preventDefault();
        close();
      }}
      // A browser may close it without asking, for example on a second Escape.
      onClose={(e) => e.target === dialog.current && close()}
      onClick={(e) => e.target === dialog.current && close()}
      onKeyDown={onKeyDown}
    >
      <div ref={sheet} className="sheet score-sheet">
        <div className="score-head touch-none lg:touch-auto" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <span aria-hidden="true" className="mx-auto block h-[5px] w-9 rounded-full bg-muted opacity-50 lg:hidden" />
          <div className="mt-1.5 -mr-2 -ml-1 grid grid-cols-[1fr_minmax(0,auto)_1fr] items-center lg:mt-0">
            <button type="button" onClick={close} aria-label="Close" className="score-close">
              <IconX size={20} />
            </button>
            <span className="text-center text-sm text-balance text-muted tabular-nums">Track {track.order} of {total}</span>
            {entry.rating == null ? (
              <button type="button" onClick={onNext} className="min-h-11 cursor-pointer justify-self-end rounded-full px-3 text-base text-accent-ink dense:min-h-9 dense:text-sm">
                Skip
              </button>
            ) : (
              <button
                type="button"
                aria-label="Clear Score"
                onClick={() => {
                  onClear();
                  update({ score: null, typed: "", notes: null, said: "" });
                  slider.current?.focus({ preventScroll: true });
                }}
                className="min-h-11 cursor-pointer justify-self-end rounded-full px-3 text-base text-accent-ink dense:min-h-9 dense:text-sm"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <h2 className="mt-2 text-center text-3xl leading-[1.15] font-bold tracking-[-0.012em] text-balance break-words text-ink">{track.name}</h2>

        <div className="mt-4 mb-3 flex items-center justify-center gap-2">
          <button type="button" onClick={() => value !== 0 && step(-1)} aria-disabled={value === 0} aria-label="Lower by a tenth" className="score-step">
            <span aria-hidden="true" className="h-[2.4px] w-[15px] rounded-full bg-current" />
          </button>
          <span aria-hidden="true" data-long={shown.length > 3 || undefined} className={cn("score-number", value == null ? "text-muted" : "text-ink")}>{shown}</span>
          <button type="button" onClick={() => value !== 10 && step(1)} aria-disabled={value === 10} aria-label="Raise by a tenth" className="score-step">
            <IconPlus size={22} />
          </button>
        </div>
        <p role="status" className="sr-only">{draft.said}</p>

        <input
          ref={slider}
          type="range"
          min={0}
          max={10}
          step={0.1}
          value={value ?? 5}
          aria-label={`Score for ${track.name}`}
          aria-valuetext={value == null ? "Not scored" : `${trackScore(value)} out of 10`}
          {...press.handlers}
          onChange={(e) => !press.ignores() && update({ score: Math.round(Number(e.target.value) * 10) / 10, typed: "" })}
          onPointerUp={(e) => {
            const ended = press.release(e);
            if (!ended) return;
            // A tap on the thumb where it rests, at 5, scores a blank track but fires no change.
            if (value == null) update({ score: Number(e.currentTarget.value), typed: "" });
            else if (!ended.moved) update(ended.from);
          }}
          style={{ "--fill": `${(value ?? 0) * 10}%` } as React.CSSProperties}
          className="slider score-slider touch-pan-y"
        />
        <div aria-hidden="true" className="flex justify-between px-1 text-xs text-muted tabular-nums"><span>0</span><span>5</span><span>10</span></div>

        {heard.length > 0 ? (
          <div className="mt-4 flex min-h-[5.25rem] flex-wrap items-center rounded-card bg-ivory px-4 py-3">
            {revealed ? (
              <ul aria-label="Friends’ scores" className="flex flex-1 flex-wrap items-center justify-around gap-x-3 gap-y-2 text-center">
                {heard.map((f) => (
                  <li key={f.id} className="min-w-12">
                    <span className="block text-2xl font-bold text-ink tabular-nums">{trackScore(f.scores[track.id])}</span>
                    <span className="block max-w-24 truncate text-sm text-muted">{f.name}</span>
                  </li>
                ))}
              </ul>
            ) : (
              // Wide enough for the words, or the button goes underneath.
              <div className="flex min-w-0 flex-[1_1_10rem] items-center gap-3.5">
                <IconLock size={24} className="shrink-0 text-muted" />
                <p className="min-w-0 flex-1 text-sm text-muted">
                  <span className="block text-base font-semibold text-ink">{heard.length === 1 ? heard[0].name : `${heard.length} friends`} scored this</span>
                  Save your score to see {heard.length === 1 ? "it" : "theirs"}.
                </p>
              </div>
            )}
            {entry.rating == null ? (
              <button type="button" onClick={onShowAnyway} className="-mr-2 ml-auto min-h-11 shrink-0 cursor-pointer rounded-full px-2 text-sm text-accent-ink">
                {revealed ? "Hide" : <>Show<br />Anyway</>}
              </button>
            ) : null}
          </div>
        ) : null}

        {before.length > 0 ? (
          <p className="mt-3 text-center text-sm text-balance text-muted">
            Earlier you gave it {listNames(before.map((s) => `${trackScore(s.score)} on ${formatDate(s.scoredAt)}`))}.
          </p>
        ) : null}

        <button
          ref={main}
          type="button"
          disabled={value == null}
          onClick={(e) => (dirty ? save(e.timeStamp) : next(e.timeStamp))}
          className="btn btn-primary btn-lg mt-5 w-full"
        >
          {value == null || dirty ? "Save Score" : hasNext ? "Next Track" : "Done"}
        </button>
        <button
          type="button"
          aria-expanded={draft.extras}
          onClick={() => update({ extras: !draft.extras })}
          className="mx-auto mt-1 -mb-2 flex min-h-11 cursor-pointer items-center gap-1 rounded-full px-3 text-base text-accent-ink dense:text-sm"
        >
          {entry.rating == null ? "Comments" : "Note, Replay and Comments"}
          <IconChevronDown size={16} className={cn("transition-transform motion-reduce:transition-none", draft.extras && "rotate-180")} />
        </button>
        {draft.extras ? (
          <TrackExtras
            track={track}
            entry={entry}
            notes={draft.notes ?? entry.notes}
            onNotes={(notes) => update({ notes })}
            onDetails={(change) => {
              onDetails(change);
              // It's in the entry now, so a newer note from another device can show.
              if (change.notes != null) update({ notes: null });
            }}
            viewer={viewer}
            revalidate={revalidate}
          />
        ) : null}
      </div>
      {children}
    </dialog>
  );
}
