import type { TrackEntry } from "@/components/album/types";
import { applyChange, type EntryChange } from "./pendingScores";

type Entries = Record<string, TrackEntry>;

export const sameEntry = (a: TrackEntry, b: TrackEntry) => a.rating === b.rating && a.replay === b.replay && a.notes === b.notes;

/**
 * Takes in scores you gave somewhere else while this page was open. Only a track the server now
 * says something new about changes, so an answer from before your last save can't undo it.
 * Whatever was changed here and the server doesn't have yet stays on top of the news.
 */
export function mergeServerScores({ entries, before, after, pending }: {
  /** What the page shows. */
  entries: Entries;
  /** What the server said last time, and what it says now. */
  before: Entries;
  after: Entries;
  /** Changes to this track that are on their way or didn't save. */
  pending: (id: string) => EntryChange;
}): { entries: Entries; news: string[] } {
  /** Tracks the server says something new about, whether or not the page takes it. */
  const news = Object.keys(after).filter((id) => !before[id] || !sameEntry(before[id], after[id]));
  const taken = news
    .map((id) => [id, applyChange(after[id], pending(id))] as const)
    .filter(([id, entry]) => !(entries[id] && sameEntry(entries[id], entry)));
  return { entries: taken.length ? { ...entries, ...Object.fromEntries(taken) } : entries, news };
}
