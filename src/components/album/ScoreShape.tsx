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
    <BarReadout tracks={tracks} onPick={onPick} className={className}>
      {(active) => (
        <div role="img" aria-label={label} className="flex h-full items-end">
          {tracks.map(({ id, score }, i) => {
            const strong = score == null ? i === current || i === active : active == null ? score === top || i === current : i === active;
            return (
              <span
                key={id}
                className={cn(
                  "min-w-0 flex-1 border-x-[1.5px] border-transparent bg-clip-padding transition-[height,opacity] duration-200 motion-reduce:transition-none",
                  strong ? "bg-accent-ink" : score == null ? "bg-line-strong" : "bg-accent opacity-80",
                  active != null && i !== active && "opacity-40",
                )}
                style={{ height: score == null ? 3 : `max(3px, ${score * 10}%)` }}
              />
            );
          })}
        </div>
      )}
    </BarReadout>
  );
}
