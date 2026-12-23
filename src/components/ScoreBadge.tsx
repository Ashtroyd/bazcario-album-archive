import type { ReactNode } from "react";
import { trackScore } from "@/lib/albumStory";
import { scoreTier } from "@/lib/scoreTier";
import { cn } from "@/lib/utils";

/** An album's score as shown: one decimal, so 7.05 reads 7.1 and 8 reads 8.0. The saved score keeps both decimals. */
export function albumScore(score: number): string {
  return trackScore(Math.round(score * 10) / 10);
}

const isScore = (score: number | null | undefined): score is number => score != null && !Number.isNaN(score);

/**
 * A 0–10 score, optionally with its word ("Great"). One decimal, as for an album;
 * `exact` keeps the second one, for a track or a song.
 */
export function ScoreBadge({
  score,
  className,
  tier = false,
  exact = false,
}: {
  score: number | null | undefined;
  className?: string;
  tier?: boolean;
  exact?: boolean;
}) {
  const rated = isScore(score);
  const word = tier && rated ? scoreTier(score) : null;
  return (
    <span className={cn("font-bold tabular-nums", rated ? "text-ink" : "text-muted", className)}>
      {!rated ? "Not rated" : exact ? trackScore(score) : albumScore(score)}
      {word ? (
        <span className="ml-1 text-[0.75em] font-medium text-muted">{word}</span>
      ) : null}
    </span>
  );
}

/** The score at the end of a row, with a few quiet words under it. Grey while the album is still being scored. */
export function ScoreStack({ score, note, settled = true, exact = false, className }: {
  score: number | null | undefined;
  note?: ReactNode;
  settled?: boolean;
  exact?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("block shrink-0 text-right", className)}>
      {isScore(score) ? (
        <span className={cn("block text-[1.0625rem] leading-[1.3] font-bold tabular-nums", settled ? "text-ink" : "text-muted")}>
          {exact ? trackScore(score) : albumScore(score)}
        </span>
      ) : null}
      {note ? <span className="block text-xs whitespace-nowrap text-muted tabular-nums">{note}</span> : null}
    </span>
  );
}
