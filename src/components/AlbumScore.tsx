import { scoreTier } from "@/lib/scoreTier";
import { cn } from "@/lib/utils";

/** An album score or an average, always to one decimal: 7.05 reads 7.1 and 8 reads 8.0. Only for showing; saved scores keep their precision. */
export function albumScore(score: number | string | null | undefined): string {
  const n = score == null || score === "" ? NaN : Number(score);
  return Number.isFinite(n) ? (Math.round(n * 10) / 10).toFixed(1) : "–";
}

/** How far apart two scores are, worked out from what's on screen so the sum always adds up. */
export function scoreGap(a: number, b: number): string {
  return Math.abs(Number(albumScore(a)) - Number(albumScore(b))).toFixed(1);
}

/** An album score in plain ink, as in the library. `tier` adds the word under it ("Great"). */
export function AlbumScore({ score, tier = false, className }: { score: number | string | null | undefined; tier?: boolean; className?: string }) {
  const word = tier && score != null ? scoreTier(Number(score)) : null;
  return (
    <span className={cn("shrink-0 text-right font-bold tracking-[-0.01em] text-ink tabular-nums", className)}>
      {albumScore(score)}
      {word ? <span className="block text-xs font-normal tracking-normal text-muted">{word}</span> : null}
    </span>
  );
}
