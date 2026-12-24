import type { TrackEntry } from "@/components/album/types";

/** The parts of a track's entry that were changed on this page. */
export type EntryChange = Partial<TrackEntry>;

export const BLANK: TrackEntry = { rating: null, replay: null, notes: "" };

/** An entry with a change on top. Without a score there is no replay value or note either. */
export function applyChange(entry: TrackEntry, change: EntryChange): TrackEntry {
  const next = { ...entry, ...change };
  return next.rating == null ? BLANK : next;
}

/**
 * Only the parts of a change that differ from what the page shows. A clear is always all three:
 * a note the page doesn't know about has to go too when a new score follows before it's sent.
 */
export function changedFields(entry: TrackEntry, change: EntryChange): EntryChange {
  if (change.rating === null) return entry.rating === null ? {} : BLANK;
  const next = { ...entry, ...change };
  const changed: EntryChange = {};
  if (next.rating !== entry.rating) changed.rating = next.rating;
  if (next.replay !== entry.replay) changed.replay = next.replay;
  if (next.notes !== entry.notes) changed.notes = next.notes;
  return changed;
}

export const isEmpty = (change: EntryChange) => Object.keys(change).length === 0;

/**
 * What a track still owes the server after a save didn't work: what was sent, under anything
 * changed since. If the score turned out to be cleared somewhere else, a replay value or note
 * has nothing to belong to, so it's only kept when a new score goes with it.
 */
export function owedAfterFailure(sent: EntryChange, since: EntryChange, cleared: boolean): EntryChange {
  const owed = { ...sent, ...since };
  return cleared && owed.rating === undefined ? {} : owed;
}
