import type { TrackEntry } from "@/components/album/types";
import { applyChange, type EntryChange } from "./pendingScores";

type Entries = Record<string, TrackEntry>;

export const sameEntry = (a: TrackEntry, b: TrackEntry) => a.rating === b.rating && a.replay === b.replay && a.notes === b.notes;

/**
 * Takes in what the server holds for your scores, which you may have changed somewhere else while
 * this page was open. An answer read before your last save to a track arrived there is out of
 * date for that track, however late it gets here, so the track is left alone. Whatever was changed
 * here and the server doesn't have yet stays on top.
 */
export function mergeServerScores({ entries, held, readAt, savedAt, pending }: {
  /** What the page shows. */
  entries: Entries;
  /** What the server held at `readAt`. Both times are from the server's clock. */
  held: Entries;
  readAt: number;
  /** When it took your last save to each track, for those saved on this page. */
  savedAt: Record<string, number>;
  /** Changes to this track that are on their way or didn't save. */
  pending: (id: string) => EntryChange;
}): { entries: Entries; current: string[] } {
  /** Tracks this answer is up to date for, whether or not the page changes. */
  const current = Object.keys(held).filter((id) => readAt >= (savedAt[id] ?? 0));
  const taken = current
    .map((id) => [id, applyChange(held[id], pending(id))] as const)
    .filter(([id, entry]) => !(entries[id] && sameEntry(entries[id], entry)));
  return { entries: taken.length ? { ...entries, ...Object.fromEntries(taken) } : entries, current };
}
