import { albumScore } from "@/components/AlbumScore";
import { sparklineDomain, sparklinePoints } from "@/lib/diary";

/** Tiny line of album scores across listens, oldest → newest, scaled to their range. */
export function ScoreSparkline({
  scores,
  width = 96,
  height = 28,
}: {
  scores: number[];
  width?: number;
  height?: number;
}) {
  const points = sparklinePoints(scores, width, height, 3, sparklineDomain(scores));
  const last = points.split(" ").at(-1)?.split(",").map(Number);
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Score history: ${scores.map(albumScore).join(", ")}`}
      className="shrink-0 text-accent"
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {last ? <circle cx={last[0]} cy={last[1]} r="3" fill="currentColor" /> : null}
    </svg>
  );
}
