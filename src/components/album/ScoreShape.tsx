import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";

/** One bar per track in running order. Unscored tracks are stubs, so it also shows progress. */
export function ScoreShape({ scores, current, className }: { scores: (number | null)[]; current: number | null; className?: string }) {
  const own = scores.filter((s): s is number => s != null);
  const top = own.length === scores.length && own.length > 1 ? Math.max(...own) : null;
  const label = own.length
    ? `Your scores in order: ${scores.map((s) => (s == null ? "not scored" : trackScore(s))).join(", ")}`
    : "No tracks scored yet";
  return (
    <div role="img" aria-label={label} className={cn("flex items-end gap-[3px]", className)}>
      {scores.map((s, i) => (
        <span
          key={i}
          className={cn(
            "min-w-0 flex-1 origin-bottom transition-[height] duration-300 motion-reduce:transition-none",
            s == null ? (i === current ? "bg-accent-ink" : "bg-line-strong") : s === top || i === current ? "bg-accent-ink" : "bg-accent opacity-80",
          )}
          style={{ height: s == null ? 3 : `max(3px, ${s * 10}%)` }}
        />
      ))}
    </div>
  );
}
