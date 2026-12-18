export type TasteMatch = {
  /** 0–100 alignment, or null when there isn't enough overlap. */
  matchPct: number | null;
  sharedTracks: number;
};

/**
 * Compare two people's per-track ratings and return how closely they align.
 * 100% = identical scores on every shared track; lower as they diverge.
 */
export function computeTasteMatch(
  mine: Map<string, number>,
  theirs: Map<string, number>,
): TasteMatch {
  let sum = 0;
  let n = 0;
  for (const [trackId, myScore] of mine) {
    const their = theirs.get(trackId);
    if (their == null) continue;
    sum += Math.abs(myScore - their);
    n += 1;
  }
  if (n === 0) return { matchPct: null, sharedTracks: 0 };
  const avgDiff = sum / n;
  return { matchPct: Math.round(100 * (1 - avgDiff / 10)), sharedTracks: n };
}

/** Tailwind text color for a taste-match %. */
export function matchColor(pct: number | null): string {
  if (pct == null) return "text-muted";
  if (pct >= 90) return "text-sage";
  if (pct >= 75) return "text-star";
  if (pct >= 60) return "text-accent";
  return "text-accent/75";
}

/** A plain-words summary of a taste-match percentage. */
export function matchWords(pct: number | null): string | null {
  if (pct == null) return null;
  if (pct >= 90) return "Near-identical taste";
  if (pct >= 75) return "Very similar taste";
  if (pct >= 60) return "Some common ground";
  return "Very different ears";
}

export type SharedAlbum = { albumId: string; title: string; mine: number; theirs: number };

/** The shared albums you agree on most and least (by album score). */
export function albumAgreement(shared: SharedAlbum[]): { closest: SharedAlbum | null; furthest: SharedAlbum | null } {
  if (shared.length === 0) return { closest: null, furthest: null };
  const gap = (a: SharedAlbum) => Math.abs(a.mine - a.theirs);
  const sorted = [...shared].sort((a, b) => gap(a) - gap(b) || a.title.localeCompare(b.title));
  const closest = sorted[0];
  const furthest = sorted.length > 1 ? sorted[sorted.length - 1] : null;
  return { closest, furthest: furthest && gap(furthest) > gap(closest) ? furthest : null };
}

/** A friend's highest-scored albums that you haven't rated yet. */
export function suggestFromFriend<T extends { albumId: string; score: number; title: string }>(
  theirs: T[],
  myRatedAlbumIds: Set<string>,
  minScore = 8,
  limit = 4,
): T[] {
  return theirs
    .filter((a) => a.score >= minScore && !myRatedAlbumIds.has(a.albumId))
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}
