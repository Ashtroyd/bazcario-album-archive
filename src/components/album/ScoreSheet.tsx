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
export function ScoreSheet({ open, openKey, track, total, entry, friends, revealed, showAnyway, onShowAnyway, hasNext, onSave, onSaveAndMove, onNext, onClose, onClear, onDetails, viewer, revalidate, children }: {
  open: boolean;
  /** Changes each time a track opens, which starts the sheet afresh. */
  openKey: number;
  track: SheetTrack;
  total: number;
  entry: TrackEntry;
  friends: AlbumFriend[];
  /** False while friends' scores for this track are kept back. */
  revealed: boolean;
  showAnyway: boolean;
  onShowAnyway: () => void;
  /** False on the last track, where the button says Done. */
  hasNext: boolean;
  onSave: (change: ScoreChange) => void;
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
  // A save that fails, or Clear, switches Save Score off while it has the focus.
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
  const close = () => open && onClose(unsaved());
  const step = (direction: 1 | -1) =>
    setDraft((d) => {
      const score = stepScore(d.score ?? entry.rating, direction);
      return { ...d, score, typed: "", said: trackScore(score) };
    });

  function save() {
    onSave(unsaved());
    update({ score: null, typed: "", notes: null, said: `Saved ${shown}` });
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (e.ctrlKey || e.metaKey || e.altKey || target.matches("input:not([type=range]), textarea")) return;
    const onSlider = target === slider.current;
    if (e.key === "Enter") {
      if (e.repeat || target === main.current || (!onSlider && target.closest("button") && draft.typed === "")) return;
      e.preventDefault();
      if (dirty) onSaveAndMove(unsaved());
      else onNext();
    } else if (onSlider && /^Arrow/.test(e.key)) {
      e.preventDefault();
      step(e.key === "ArrowUp" || e.key === "ArrowRight" ? 1 : -1);
    } else {
      const next = typeScore(draft.typed, e.key);
      if (!next) return;
      e.preventDefault();
      update({ ...next, said: next.score == null ? "" : trackScore(next.score) });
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
        <div className="touch-none lg:touch-auto" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <span aria-hidden="true" className="mx-auto block h-[5px] w-9 rounded-full bg-muted opacity-50 lg:hidden" />
          <div className="mt-1.5 -mr-2 -ml-1 grid grid-cols-[1fr_auto_1fr] items-center lg:mt-0">
            <button type="button" onClick={close} aria-label="Close" className="grid size-11 cursor-pointer place-items-center rounded-full bg-ivory text-ink dense:size-9">
              <IconX size={20} />
            </button>
            <span className="text-sm text-muted tabular-nums">Track {track.order} of {total}</span>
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
                  update({ score: null, typed: "", notes: null, said: "Score cleared" });
                  slider.current?.focus({ preventScroll: true });
                }}
                className="min-h-11 cursor-pointer justify-self-end rounded-full px-3 text-base text-accent-ink dense:min-h-9 dense:text-sm"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <h2 className="mt-3 text-center text-3xl leading-[1.15] font-bold tracking-[-0.025em] text-balance break-words text-ink">{track.name}</h2>

        <div className="mt-4 mb-3 flex items-center justify-center gap-2">
          <button type="button" onClick={() => step(-1)} disabled={value === 0} aria-label="Lower by a tenth" className="score-step">
            <span aria-hidden="true" className="h-[2.4px] w-4 rounded-full bg-current" />
          </button>
          <span aria-hidden="true" data-long={shown.length > 3 || undefined} className={cn("score-number", value == null ? "text-muted" : "text-ink")}>{shown}</span>
          <button type="button" onClick={() => step(1)} disabled={value === 10} aria-label="Raise by a tenth" className="score-step">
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
          onChange={(e) => update({ score: Math.round(Number(e.target.value) * 10) / 10, typed: "" })}
          // A tap on the thumb where it rests, at 5, doesn't count as a change.
          onPointerUp={(e) => value == null && update({ score: Number(e.currentTarget.value), typed: "" })}
          style={{ "--fill": `${(value ?? 0) * 10}%` } as React.CSSProperties}
          className="slider score-slider"
        />
        <div aria-hidden="true" className="flex justify-between px-1 text-xs text-muted tabular-nums"><span>0</span><span>5</span><span>10</span></div>

        {heard.length > 0 ? (
          <div className="mt-4 flex min-h-[5.25rem] items-center rounded-3xl bg-ivory px-4 py-3">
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
              <>
                <IconLock size={24} className="mr-3.5 shrink-0 text-muted" />
                <p className="min-w-0 flex-1 text-sm text-muted">
                  <span className="block text-base font-semibold text-ink">{heard.length === 1 ? heard[0].name : `${heard.length} friends`} scored this</span>
                  Save your score to see {heard.length === 1 ? "it" : "theirs"}.
                </p>
              </>
            )}
            {entry.rating == null ? (
              <button type="button" onClick={onShowAnyway} className="-mr-2 min-h-11 shrink-0 cursor-pointer rounded-full px-2 text-sm text-accent-ink">
                {showAnyway ? "Hide" : <>Show<br />Anyway</>}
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
          onClick={() => (dirty ? save() : onNext())}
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
            onDetails={onDetails}
            viewer={viewer}
            revalidate={revalidate}
          />
        ) : null}
      </div>
      {children}
    </dialog>
  );
}
