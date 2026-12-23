import type { CSSProperties } from "react";
import { BarReadout, type BarTrack } from "@/components/BarReadout";
import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";

/** One bar per track in running order. Unscored tracks are stubs, so it also shows progress. */
export function ScoreShape({ tracks, current, onPick, className }: {
  tracks: BarTrack[];
  current: number | null;
  onPick: (track: BarTrack) => void;
  className?: string;
}) {
  const own = tracks.flatMap((t) => (t.score == null ? [] : [t.score]));
  const top = own.length === tracks.length && own.length > 1 ? Math.max(...own) : null;
  const label = own.length
    ? `Your scores in order: ${tracks.map((t) => (t.score == null ? "not scored" : trackScore(t.score))).join(", ")}`
    : "No tracks scored yet";
  return (
    <BarReadout
      tracks={tracks}
      onPick={onPick}
      className={cn("mx-auto w-full", className)}
      // A short album gets a short row, but the box that names a track keeps its width.
      style={{ maxWidth: `${tracks.length * 2.75}rem`, "--readout": "calc(100vw - 2 * var(--gutter))" } as CSSProperties}
    >
      {(active) => (
        <div role="img" aria-label={label} className={cn("track-bars flex h-full items-end", tracks.length > 16 ? "gap-0.5" : "gap-1 md:gap-1.5")}>
          {tracks.map(({ id, score }, i) => {
            const strong = score == null ? i === current || i === active : active == null ? score === top || i === current : i === active;
            return (
              <span
                key={id}
                className={cn(
                  "min-w-0 flex-1 transition-[height,opacity] duration-200 motion-reduce:transition-none",
                  tracks.length > 16 ? "rounded-[3px]" : "rounded-[4px]",
                  strong ? "bg-(--c-best)" : score == null ? "bg-line-strong" : "bg-current",
                  active != null && i !== active && "opacity-40",
                )}
                style={{ height: score == null ? 4 : `max(4px, ${score * 10}%)` }}
              />
            );
          })}
        </div>
      )}
    </BarReadout>
  );
}
