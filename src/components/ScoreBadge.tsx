import { scoreTier } from "@/lib/scoreTier";
import { cn, formatScore, scoreColor } from "@/lib/utils";

/** A 0–10 score in its band colour, optionally with the band's word ("Great"). */
export function ScoreBadge({
  score,
  className,
  tier = false,
}: {
  score: number | null | undefined;
  className?: string;
  tier?: boolean;
}) {
  const isRated = score !== null && score !== undefined && !Number.isNaN(score);
  const word = tier && isRated ? scoreTier(score) : null;
  return (
    <span className={cn("font-semibold tabular-nums", scoreColor(score), className)}>
      {isRated ? formatScore(score) : "Not rated"}
      {word ? (
        <span className="ml-1 text-[0.75em] font-medium text-muted">{word}</span>
      ) : null}
    </span>
  );
}

/** Larger circular overall-score display. */
export function ScoreCircle({
  score,
  label = "Overall",
}: {
  score: number | null | undefined;
  label?: string;
}) {
  const word = scoreTier(score);
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-surface px-5 py-3 shadow-[0_1px_2px_rgba(38,37,33,0.06)]">
      <ScoreBadge score={score} className={score == null ? "text-sm" : "text-3xl"} />
      {word ? <span className="text-xs font-medium text-body">{word}</span> : null}
      <span className="mt-0.5 text-[10px] tracking-wide text-muted uppercase">
        {label}
      </span>
    </div>
  );
}
