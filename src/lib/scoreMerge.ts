import type { TrackEntry } from "@/components/album/types";

type Entries = Record<string, TrackEntry>;

export const sameEntry = (a: TrackEntry, b: TrackEntry) => a.rating === b.rating && a.replay === b.replay && a.notes === b.notes;

/**
 * Takes in scores you gave somewhere else while this page was open. Only a track the server now
 * says something new about changes, so an answer from before your last save can't undo it, and
 * one with a change here that the server doesn't have keeps what's here.
 */
export function mergeServerScores({ entries, before, after, unsaved }: {
  /** What the page shows. */
  entries: Entries;
  /** What the server said last time, and what it says now. */
  before: Entries;
  after: Entries;
  /** This track has a change that is on its way or didn't save. */
  unsaved: (id: string) => boolean;
}): { entries: Entries; news: string[] } {
  /** Tracks the server says something new about, whether or not the page takes it. */
  const news = Object.keys(after).filter((id) => !before[id] || !sameEntry(before[id], after[id]));
  const taken = news.filter((id) => !unsaved(id) && !(entries[id] && sameEntry(entries[id], after[id])));
  return { entries: taken.length ? { ...entries, ...Object.fromEntries(taken.map((id) => [id, after[id]])) } : entries, news };
}
