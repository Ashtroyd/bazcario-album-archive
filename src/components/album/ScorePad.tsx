"use client";

import { useState } from "react";
import { trackScore } from "@/lib/albumStory";
import { normalizeRatingInput } from "@/lib/ratingInput";
import { cn } from "@/lib/utils";

const key = "min-h-11 rounded-lg font-serif text-lg font-bold tabular-nums transition-colors sm:min-h-10";
const off = "bg-surface text-ink hover:bg-paper active:bg-line";
const on = "bg-accent-strong text-white";

/**
 * Two steps: a whole number saves straight away, then an optional tenth
 * finishes the score. Typing works too (Enter saves and moves on).
 */
export function ScorePad({
  trackName,
  score,
  onScore,
  onNext,
  autoFocus,
}: {
  trackName: string;
  score: number | null;
  /** `done` is true when nothing more is expected, so the next track can open. */
  onScore: (score: number, done: boolean) => void;
  onNext: () => void;
  autoFocus: boolean;
}) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState(false);
  const whole = score == null ? null : Math.floor(score);

  function submit() {
    const value = normalizeRatingInput(typed);
    if (value === "") return onNext();
    if (value == null) return setProblem(true);
    onScore(Number(value), true);
  }

  return (
    <div className="space-y-2">
      <div role="group" aria-label={`Score for ${trackName}`} className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
        {Array.from({ length: 11 }, (_, n) => (
          <button key={n} type="button" aria-label={`${n} out of 10`} aria-pressed={whole === n} onClick={() => onScore(n, n === 10)} className={cn(key, whole === n ? on : off)}>
            {n}
          </button>
        ))}
        <button type="button" onClick={onNext} className="min-h-11 rounded-lg text-sm font-semibold text-ink hover:bg-surface sm:min-h-10">
          {score == null ? "Skip" : "Next"}
        </button>
      </div>
      {whole != null && whole < 10 ? (
        <div role="group" aria-label="Add a tenth" className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {Array.from({ length: 10 }, (_, n) => {
            const value = Math.round(whole * 10 + n) / 10;
            return (
              <button key={n} type="button" aria-label={trackScore(value)} aria-pressed={score === value} onClick={() => onScore(value, true)} className={cn(key, score === value ? on : off)}>
                .{n}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="hidden items-center gap-3 text-sm text-body sm:flex">
        <label className="flex items-center gap-2">
          Or type it
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={autoFocus}
            value={typed}
            placeholder={score == null ? "8.4" : trackScore(score)}
            aria-label={`Type a score for ${trackName}`}
            aria-invalid={problem}
            onChange={(e) => {
              setTyped(e.target.value);
              setProblem(false);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              submit();
            }}
            className="h-10 w-20 rounded-lg border border-line-strong bg-surface px-2 text-center font-semibold text-ink tabular-nums placeholder:font-normal placeholder:text-muted"
          />
        </label>
        <span role={problem ? "alert" : undefined} className={problem ? "text-danger" : ""}>
          {problem ? "Use a score from 0 to 10." : "Enter saves and opens the next track. 87 means 8.7."}
        </span>
      </div>
    </div>
  );
}
