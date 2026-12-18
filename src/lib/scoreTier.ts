/**
 * Word labels for 0–10 scores. A bare "7.43" says little at a glance; a word
 * next to it ("Good") makes the number readable and keeps the scale honest.
 */
export const SCORE_TIERS = [
  { min: 9, label: "Essential" },
  { min: 8, label: "Great" },
  { min: 7, label: "Good" },
  { min: 6, label: "Decent" },
  { min: 5, label: "Mixed" },
  { min: 3, label: "Weak" },
  { min: 0, label: "Poor" },
] as const;

export type ScoreTier = (typeof SCORE_TIERS)[number]["label"];

export function scoreTier(score: number | null | undefined): ScoreTier | null {
  if (score == null || Number.isNaN(score)) return null;
  // Round to the two decimals that are shown, so 8.999 reads as "Essential" 9.
  const shown = Math.round(score * 100) / 100;
  return SCORE_TIERS.find((t) => shown >= t.min)?.label ?? null;
}

/** An album is a draft until every track has a score. */
export function ratingProgress(rated: number, total: number) {
  return {
    rated,
    total,
    complete: total > 0 && rated >= total,
    label: `${rated} of ${total} track${total === 1 ? "" : "s"} rated`,
  };
}

/** Average of the scores present; null when there are none. */
export function averageScore(scores: (number | null | undefined)[]): number | null {
  const present = scores.filter((s): s is number => s != null && !Number.isNaN(s));
  if (present.length === 0) return null;
  return Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 100) / 100;
}

/** "+½" on a whole score, or back down to the whole score on a half. */
export function toggleHalf(score: number): number {
  const whole = Math.floor(score);
  if (score - whole >= 0.5) return whole;
  return Math.min(10, whole + 0.5);
}

/**
 * Album score weighted by track length, so a 9-minute track counts more than a
 * 1-minute interlude. Null unless at least two tracks are rated and every rated
 * track has a known length.
 */
export function weightedAverage(
  tracks: { rating: number | null | undefined; durationMs: number | null | undefined }[],
): number | null {
  const rated = tracks.filter((t) => t.rating != null && Number.isFinite(t.rating));
  if (rated.length < 2) return null;
  let total = 0;
  let weight = 0;
  for (const t of rated) {
    if (!t.durationMs || t.durationMs <= 0) return null;
    total += Number(t.rating) * t.durationMs;
    weight += t.durationMs;
  }
  return Math.round((total / weight) * 100) / 100;
}

/** "42 min", or "1 hr 5 min" for long albums. */
export function formatRuntime(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${rest} min`;
}
