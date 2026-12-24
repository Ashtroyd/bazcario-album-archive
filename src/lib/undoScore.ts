import type { TrackEntry } from "@/components/album/types";
import { applyChange, BLANK, type EntryChange } from "./pendingScores";

/** Something you did to a track's score: what the track held before it, and after. */
export type ScoreAction = { before: TrackEntry; after: TrackEntry };

const FIELDS = ["rating", "replay", "notes"] as const;
export type Field = (typeof FIELDS)[number];

export const CHANGED_SINCE = "This track has changed since, so nothing was undone.";

/** The server rounds scores to two decimals and trims notes. */
const stored = (value: TrackEntry[Field]) => (typeof value === "number" ? Math.round(value * 100) / 100 : typeof value === "string" ? value.trim() : value);
const same = (a: TrackEntry[Field], b: TrackEntry[Field]) => stored(a) === stored(b);

/**
 * What a save did, for Undo. Before it, the track held the row the server says was `replaced`,
 * under your own changes that were still `waiting` to be sent when you made this one. What the
 * page showed doesn't count, as it may be out of date. Null when there is nothing to take back:
 * the replaced row isn't known, or the track already held this.
 */
export function savedAction(replaced: TrackEntry | null | undefined, waiting: EntryChange, change: EntryChange): ScoreAction | null {
  if (replaced === undefined) return null;
  const before = applyChange(replaced ?? BLANK, waiting);
  const after = applyChange(before, change);
  return FIELDS.every((f) => same(before[f], after[f])) ? null : { before, after };
}

/**
 * What to change to take back only what an action did, given what the track holds now. A field
 * that has changed again since is left alone. Taking back a first score removes the whole row,
 * and taking back a clear brings a whole row back, so those happen in full or not at all.
 */
export function undoChange({ before, after }: ScoreAction, now: TrackEntry): EntryChange {
  if (after.rating == null) return now.rating == null ? before : {};
  if (now.rating == null) return {};
  if (before.rating == null) return FIELDS.every((f) => same(now[f], after[f])) ? before : {};
  return pick(before, FIELDS.filter((f) => !same(before[f], after[f]) && same(now[f], after[f])));
}

/**
 * Checks an undo against what the server holds just before it is sent. `fields` are the parts
 * of `sent` that belong to the undo; anything else in it was changed here and always goes.
 */
export function checkUndo(action: ScoreAction, fields: readonly Field[], sent: EntryChange, now: TrackEntry): { send: EntryChange; refused: boolean; nothingUndone: boolean } {
  const allowed = undoChange(action, now);
  // Already back to what it was: an earlier try got there but its answer was lost.
  const refused = fields.filter((f) => !(f in allowed) && !same(now[f], action.before[f]));
  const send = pick(sent, FIELDS.filter((f) => f in sent && (f in allowed || !fields.includes(f))));
  return { send, refused: refused.length > 0, nothingUndone: refused.length > 0 && !fields.some((f) => f in allowed) };
}

/** An undo's parts, less those changed again here before it was sent. */
export function undoFields(fields: readonly Field[], since: EntryChange): readonly Field[] {
  return since.rating === null ? [] : fields.filter((f) => !(f in since));
}

const pick = (entry: EntryChange, fields: readonly Field[]): EntryChange => Object.fromEntries(fields.map((f) => [f, entry[f]]));
