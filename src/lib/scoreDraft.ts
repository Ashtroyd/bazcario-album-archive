import { normalizeRatingInput } from "./ratingInput";

/** Where the first press of + or - lands on a track with no score yet. */
export const FIRST_STEP = 5;

/** One tenth up or down, staying from 0 to 10. A score such as 8.75 goes to the next whole tenth. */
export function stepScore(score: number | null, direction: 1 | -1): number {
  if (score == null) return FIRST_STEP;
  // Rounded first: 8.7 * 10 is 86.99999999999999.
  const tenths = Math.round(score * 1000) / 100;
  const next = direction > 0 ? Math.floor(tenths) + 1 : Math.ceil(tenths) - 1;
  return Math.max(0, Math.min(100, next)) / 10;
}

/**
 * Digits typed straight onto the scoring sheet: "8" then "7" is 8.7, "10" is 10.
 * Returns the text so far and the score it stands for, or null for a key that isn't
 * part of a score. A key that can't continue the text starts a new score.
 */
export function typeScore(typed: string, key: string): { typed: string; score: number | null } | null {
  if (key === "Backspace") {
    if (typed === "") return null;
    return read(typed.slice(0, -1));
  }
  if (!/^[\d.,]$/.test(key)) return null;
  const mark = key === "," ? "." : key;
  if (mark === "." && typed.includes(".")) return read(typed);
  const next = typed + mark;
  if (/^\d{0,3}$|^\d{1,2}\.\d{0,2}$|^\.\d{0,2}$/.test(next)) {
    const value = read(next);
    if (value.score != null || next === ".") return value;
  }
  return read(mark);
}

function read(typed: string) {
  const value = typed === "" || typed === "." ? "" : normalizeRatingInput(typed);
  return { typed, score: value ? Number(value) : null };
}

/** The next track without a score after this one, going round to the start; null when none are left. */
export function nextUnscored(ids: string[], scored: (id: string) => boolean, after: number): string | null {
  const order = [...ids.slice(after + 1), ...ids.slice(0, after)];
  return order.find((id) => !scored(id)) ?? null;
}

/** Where to pick up an album: the first gap after the furthest track scored, else the first gap. */
export function resumeIndex(scores: (number | null)[]): number {
  const last = scores.findLastIndex((s) => s != null);
  const after = scores.findIndex((s, i) => i > last && s == null);
  return after >= 0 ? after : scores.findIndex((s) => s == null);
}
