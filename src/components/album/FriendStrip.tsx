/** Your score (bar) among your friends' (rings) on one small scale. Decorative: the row's label has the numbers. */
export function FriendStrip({ mine, theirs, from }: { mine: number | null; theirs: number[]; from: number }) {
  const at = (score: number) => `${(Math.max(0, score - from) / (10 - from)) * 100}%`;
  return (
    <span aria-hidden="true" className="relative mx-1 block h-6">
      <span className="absolute inset-x-0 top-1/2 h-px bg-line-strong" />
      {theirs.map((score, i) => (
        <span key={i} className="absolute top-1/2 -mt-[4.5px] -ml-[4.5px] size-[9px] rounded-full border-[1.5px] border-muted" style={{ left: at(score) }} />
      ))}
      {mine != null ? <span className="absolute top-1/2 -mt-2.5 -ml-0.5 h-5 w-1 bg-accent-ink" style={{ left: at(mine) }} /> : null}
    </span>
  );
}
