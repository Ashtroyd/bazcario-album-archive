import type { ReplayValue } from "@/lib/types";

const REPLAY_VALUES = new Set<unknown>(["Low", "Medium", "High", "Very High"] satisfies ReplayValue[]);

/** What the extension asked to change. A field it left out isn't here, and stays as it is. */
export type ExtensionRatingInput = {
  /** Null clears the score, with its replay value and note. */
  rating?: number | null;
  replayValue?: ReplayValue | null;
  notes?: string | null;
};

/** Reads a rating request. Null when something in it isn't valid, or it asks for no change at all. */
export function parseExtensionRatingInput(value: unknown): ExtensionRatingInput | null {
  if (!value || typeof value !== "object") return null;
  const { rating, replayValue, notes } = value as Record<string, unknown>;
  const input: ExtensionRatingInput = {};

  if (rating === null || rating === "") input.rating = null;
  else if (rating !== undefined) {
    // Number() would turn a blank string, false or an empty list into a score of 0.
    if (typeof rating !== "number" && (typeof rating !== "string" || !rating.trim())) return null;
    const score = Number(rating);
    if (!Number.isFinite(score) || score < 0 || score > 10) return null;
    input.rating = Math.round(score * 100) / 100;
  }

  if (replayValue === null || replayValue === "") input.replayValue = null;
  else if (replayValue !== undefined) {
    if (!REPLAY_VALUES.has(replayValue)) return null;
    input.replayValue = replayValue as ReplayValue;
  }

  if (notes === null) input.notes = null;
  else if (notes !== undefined) {
    if (typeof notes !== "string") return null;
    input.notes = notes.trim() || null;
    if (input.notes && input.notes.length > 1000) return null;
  }

  return Object.keys(input).length > 0 ? input : null;
}

/** The replay value and note columns to write: only the ones that were sent. */
export function detailColumns({ replayValue, notes }: ExtensionRatingInput): { replay_value?: ReplayValue | null; notes?: string | null } {
  return {
    ...(replayValue !== undefined && { replay_value: replayValue }),
    ...(notes !== undefined && { notes }),
  };
}

/** Shown when a note or replay value has no score to belong to any more. */
export const SCORE_CLEARED = "This score was cleared somewhere else. Score it again to add a note or replay value.";
