"use client";

import { useState } from "react";
import { useSliderPress } from "@/components/album/useSliderPress";
import { trackScore } from "@/lib/albumStory";
import { normalizeRatingInput } from "@/lib/ratingInput";
import { cn } from "@/lib/utils";

const round = "grid size-12 shrink-0 cursor-pointer place-items-center rounded-full bg-ivory text-ink transition hover:bg-line active:scale-95";

/** One tenth up or down, landing on a tenth: 8.75 goes to 8.8 or 8.7. A blank score starts at 5. */
function nudge(score: number | null, by: 1 | -1): number {
  if (score == null) return 5;
  const tenths = by > 0 ? Math.floor(score * 10 + 1 + 1e-6) : Math.ceil(score * 10 - 1 - 1e-6);
  return Math.min(100, Math.max(0, tenths)) / 10;
}

/**
 * Scoring one song: a big number you can type over, minus and plus, and a slider.
 * Blank until you choose. `onScore` gets every change; `settled` is false while a
 * finger is still moving the slider, and when a touch that became a scroll puts the old score back.
 */
export function ScoreDial({ id, label, score, onScore }: {
  id: string;
  label: string;
  score: number | null;
  onScore: (score: number | null, settled: boolean) => void;
}) {
  // What is being typed, until it's left or Enter is pressed.
  const [typed, setTyped] = useState<string | null>(null);
  const press = useSliderPress(score, (from) => onScore(from, false));

  function finishTyping() {
    if (typed == null) return;
    const next = normalizeRatingInput(typed);
    setTyped(null);
    if (next && Number(next) !== score) onScore(Number(next), true);
  }

  return (
    <div>
      <div className="flex items-center justify-center gap-3">
        <button type="button" aria-label={`Lower ${label} by a tenth`} onClick={() => onScore(nudge(score, -1), true)} className={round}>
          <Sign />
        </button>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={`Score for ${label}, out of 10`}
          value={typed ?? (score == null ? "" : trackScore(score))}
          placeholder="–"
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => setTyped(e.target.value.slice(0, 5))}
          onBlur={finishTyping}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="h-[1.1em] w-full max-w-52 min-w-0 rounded-field bg-transparent text-center text-[clamp(3.25rem,19vw,5rem)]! leading-none font-bold tracking-[-0.045em] text-ink tabular-nums placeholder:text-muted"
        />
        <button type="button" aria-label={`Raise ${label} by a tenth`} onClick={() => onScore(nudge(score, 1), true)} className={round}>
          <Sign plus />
        </button>
      </div>
      <input
        type="range"
        min="0"
        max="10"
        step="0.1"
        aria-label={`Score for ${label}`}
        aria-valuetext={score == null ? "Not scored" : trackScore(score)}
        value={score ?? 5}
        {...press.handlers}
        onChange={(e) => !press.isScrolling() && onScore(Number(e.target.value), false)}
        onPointerUp={(e) => {
          const ended = press.release(e);
          if (!ended) return;
          // Letting go in the middle of a blank slider is still a choice, though its value never changed.
          if (ended.moved || ended.from == null) onScore(Number(e.currentTarget.value), true);
          else if (score !== ended.from) onScore(ended.from, false);
        }}
        onKeyUp={(e) => /^(Arrow|Page|Home|End)/.test(e.key) && score != null && onScore(score, true)}
        className={cn("slider mt-2 touch-pan-y", score == null && "opacity-80")}
        style={{ "--fill": `${(score ?? 0) * 10}%` } as React.CSSProperties}
      />
      <div aria-hidden="true" className="flex justify-between px-1 text-xs text-muted tabular-nums">
        <span>0</span><span>5</span><span>10</span>
      </div>
    </div>
  );
}

function Sign({ plus = false }: { plus?: boolean }) {
  return (
    <svg aria-hidden="true" width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round">
      <path d={plus ? "M12 5v14M5 12h14" : "M5 12h14"} />
    </svg>
  );
}
