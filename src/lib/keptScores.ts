import { applyChange, isEmpty, type EntryChange } from "./pendingScores";
import type { Field, ScoreAction } from "./undoScore";

/** An undo waiting to be sent, and which of the owed changes are its own. */
export type QueuedUndo = { action: ScoreAction; fields: readonly Field[] };

/** A change to one track that the server doesn't have. */
export type KeptTrack = {
  name: string;
  change: EntryChange;
  undo?: QueuedUndo;
  /** The change was made on top of what the server held at this time, on its own clock. */
  after: number;
  /** False while it's still on its way. */
  failed: boolean;
};
export type KeptAlbum = { title: string; tracks: Record<string, KeptTrack> };
/** By album. */
export type Kept = Record<string, KeptAlbum>;

const NONE: Kept = {};
const PREFIX = "archive:unsaved:";
const REPLAY: readonly unknown[] = [null, "Low", "Medium", "High", "Very High"];
const FIELDS: readonly unknown[] = ["rating", "replay", "notes"];

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isRating = (value: unknown) => value === null || (typeof value === "number" && value >= 0 && value <= 10);

/** The parts of a change, or null if any of them isn't something a person can enter. */
function readChange(value: unknown): EntryChange | null {
  if (!isObject(value)) return null;
  if ("rating" in value && !isRating(value.rating)) return null;
  if ("replay" in value && !REPLAY.includes(value.replay)) return null;
  if ("notes" in value && typeof value.notes !== "string") return null;
  return Object.fromEntries(Object.entries(value).filter(([field]) => FIELDS.includes(field)));
}

function readUndo(value: unknown): QueuedUndo | null {
  if (!isObject(value) || !isObject(value.action) || !Array.isArray(value.fields) || !value.fields.every((f) => FIELDS.includes(f))) return null;
  const before = readChange(value.action.before);
  const after = readChange(value.action.after);
  if (!before || !after || Object.keys(before).length < 3 || Object.keys(after).length < 3) return null;
  return { action: { before, after } as ScoreAction, fields: value.fields as Field[] };
}

/** Reads what was stored. Anything that isn't right is left out. How a save that was on its way ended isn't known, so it counts as failed. */
export function parseKept(text: string | null): Kept {
  let stored: unknown;
  try {
    stored = JSON.parse(text ?? "null");
  } catch {
    return NONE;
  }
  if (!isObject(stored)) return NONE;
  const kept: Kept = {};
  for (const [albumId, album] of Object.entries(stored)) {
    if (!isObject(album) || typeof album.title !== "string" || !isObject(album.tracks)) continue;
    const tracks: KeptAlbum["tracks"] = {};
    for (const [id, track] of Object.entries(album.tracks)) {
      if (!isObject(track) || typeof track.name !== "string" || typeof track.after !== "number") continue;
      const change = readChange(track.change);
      // An undo without its guard could take back something newer, so it's not kept at all.
      const undo = track.undo === undefined ? undefined : readUndo(track.undo);
      if (!change || isEmpty(change) || undo === null) continue;
      tracks[id] = { name: track.name, change, ...(undo && { undo }), after: track.after, failed: true };
    }
    if (Object.keys(tracks).length > 0) kept[albumId] = { title: album.title, tracks };
  }
  return kept;
}

/** Whether the server already holds a change, because it got there and only the answer was lost. */
export function alreadyHeld(held: Parameters<typeof applyChange>[0], change: EntryChange): boolean {
  if (change.rating === null) return held.rating === null;
  return (
    (change.rating === undefined || Math.round(change.rating * 100) / 100 === held.rating) &&
    (change.replay === undefined || change.replay === held.replay) &&
    (change.notes === undefined || change.notes.trim() === held.notes)
  );
}

/** What to say about the changes that didn't save, and the album to open for them. */
export function keptNotice(albums: [string, KeptAlbum][]): { albumId: string; text: string } | null {
  const failed = albums.flatMap(([albumId, album]) =>
    Object.values(album.tracks).filter((t) => t.failed).map((t) => ({ albumId, title: album.title, name: t.name, score: typeof t.change.rating === "number" })),
  );
  const first = failed[0];
  if (!first) return null;
  // The names may be cut short, so they come last.
  const text =
    failed.length === 1
      ? `Not saved: your ${first.score ? "score for" : "change to"} ${first.name} on ${first.title}.`
      : `${failed.length} ${failed.every((t) => t.score) ? "scores" : "changes"} didn’t save, including ${first.name} on ${first.title}.`;
  return { albumId: first.albumId, text };
}

/*
 * The changes themselves, by person, for as long as this tab is open. They're also in
 * sessionStorage, because an iPhone doesn't warn before leaving and going back while offline
 * loads the whole page again. Only used in the browser.
 */
const people = new Map<string, Kept>();
const listeners = new Set<() => void>();
let era = 0;

function storage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** What this person's saves still owe the server. The same object until something changes. */
export function getKept(userId: string): Kept {
  let kept = people.get(userId);
  if (!kept) {
    let text: string | null = null;
    try {
      text = storage()?.getItem(PREFIX + userId) ?? null;
    } catch {
      // Storage is blocked: what's in memory still works.
    }
    kept = parseKept(text);
    people.set(userId, kept);
  }
  return kept;
}

/** Nothing is ever kept on the server, or while the page is starting up. */
export const noneKept = () => NONE;

export function keepAlbum(userId: string, albumId: string, album: KeptAlbum) {
  const { [albumId]: before, ...others } = getKept(userId);
  const empty = Object.keys(album.tracks).length === 0;
  if (empty && !before) return;
  const kept = empty ? others : { ...others, [albumId]: album };
  people.set(userId, kept);
  try {
    if (Object.keys(kept).length > 0) storage()?.setItem(PREFIX + userId, JSON.stringify(kept));
    else storage()?.removeItem(PREFIX + userId);
  } catch {
    // Full or blocked.
  }
  listeners.forEach((listener) => listener());
}

/** Goes up at every sign-out. Changes made before the last one are never sent or kept. */
export const keptEra = () => era;

/** Signing out: nothing stays behind for the next person on this device. */
export function forgetKept() {
  era += 1;
  people.clear();
  try {
    const store = storage();
    if (store) Object.keys(store).filter((key) => key.startsWith(PREFIX)).forEach((key) => store.removeItem(key));
  } catch {
    // Blocked, so nothing was stored either.
  }
  listeners.forEach((listener) => listener());
}

/** Someone else's session may have ended without a sign-out here, so theirs goes when you arrive. */
export function forgetOthers(userId: string) {
  for (const id of people.keys()) if (id !== userId) people.delete(id);
  try {
    const store = storage();
    if (store) Object.keys(store).filter((key) => key.startsWith(PREFIX) && key !== PREFIX + userId).forEach((key) => store.removeItem(key));
  } catch {
    // Blocked, so nothing was stored either.
  }
}

export function subscribeKept(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
