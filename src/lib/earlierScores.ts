/** Scores you have changed: what a track had before, and what that did to the album. */

export type EarlierScore = { score: number; scoredAt: string };

/**
 * Earlier scores, oldest first, without repeats: clearing a score and undoing
 * it, or changing it back, is not a new opinion.
 */
export function earlierScores(rows: EarlierScore[], current: number | null): EarlierScore[] {
  const sorted = [...rows].sort((a, b) => a.scoredAt.localeCompare(b.scoredAt));
  const kept = sorted.filter((row, i) => row.score !== sorted[i - 1]?.score);
  if (kept.length > 0 && kept[kept.length - 1].score === current) kept.pop();
  return kept;
}

export type ScoreChange = { id: string; name: string; from: number; to: number };

/** Tracks whose score differs from the first one you gave, biggest change first, and the album average back then. */
export function albumChanges(tracks: { id: string; name: string; score: number | null; earlier: EarlierScore[] }[]) {
  const scored = tracks.flatMap((t) => {
    if (t.score == null) return [];
    return [{ id: t.id, name: t.name, from: earlierScores(t.earlier, t.score)[0]?.score ?? t.score, to: t.score }];
  });
  const changed: ScoreChange[] = scored
    .filter((t) => t.from !== t.to)
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from));
  const first = scored.length ? scored.reduce((n, t) => n + t.from, 0) / scored.length : null;
  return { changed, first };
}
