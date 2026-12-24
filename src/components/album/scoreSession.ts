import { saveTrackRating, type TrackSaveResult } from "@/app/actions/ratings";
import { alreadyHeld, getKept, keepAlbum, keptEra, type KeptAlbum, type QueuedUndo } from "@/lib/keptScores";
import { readMyScore, signedInAs } from "@/lib/my-track-score";
import { applyChange, changedFields, isEmpty, owedAfterFailure, type EntryChange } from "@/lib/pendingScores";
import { mergeServerScores } from "@/lib/scoreMerge";
import { CHANGED_SINCE, checkUndo, savedAction, undoFields, type Field, type ScoreAction } from "@/lib/undoScore";
import type { SaveNotice, SheetTrack, TrackEntry } from "./types";

/** Something that was saved, for Undo. `request` is its place among the track's saves. */
export type SavedAction = ScoreAction & { request: number };

/** What the album page shows of a session. */
export type Shown = {
  entries: Record<string, TrackEntry>;
  /** What the server holds for each track, and whether the last save to finish failed. */
  server: Record<string, { stored: number | null; failed: boolean }>;
  /** Saves that haven't been answered. */
  saving: number;
};

/** The album page, while it's open. */
export type View = { show: (shown: Shown) => void; notice: (notice: SaveNotice | null) => void; refresh: () => void };

/**
 * One person's scores for one album, and the saves behind them. It outlives the page, so a save
 * that is still on its way when you leave ends right whether or not you've come back by then.
 */
export type ScoreSession = Shown & {
  userId: string;
  album: { id: string; title: string };
  era: number;
  view: View | null;
  tracks: SheetTrack[];
  /** When `tracks` were read, on the server's clock. */
  readAt: number;
  /** Tracks whose latest change the server doesn't have, by id, with their names. */
  unsaved: Map<string, string>;
  /** Tracks with a change from an earlier visit, which may have been someone else's by now. */
  earlier: Set<string>;
  /** What you changed on each track that hasn't been sent, or didn't save. */
  owed: Record<string, EntryChange>;
  /** What is on its way for each track, and the undo it came from. */
  sending: Record<string, EntryChange>;
  sendingUndo: Record<string, QueuedUndo | undefined>;
  /** An undo waiting to be sent for each track. */
  undoing: Record<string, QueuedUndo | undefined>;
  /** Your own changes the server didn't have yet when you made the latest one on each track. */
  waiting: Record<string, EntryChange>;
  /** When the server took the last save to each track, on its own clock. */
  savedAt: Record<string, number>;
  /** For a change from storage: only an answer read after this can show that it did get through. */
  after: Record<string, number>;
  queues: Record<string, Promise<TrackSaveResult>>;
  requests: Record<string, number>;
};

/** Only filled in the browser, from effects, so nothing is shared between people on the server. */
const sessions = new Map<string, ScoreSession>();

export const fromServer = (tracks: SheetTrack[]): Shown => ({
  entries: Object.fromEntries(tracks.map((t) => [t.id, t.mine])),
  server: Object.fromEntries(tracks.map((t) => [t.id, { stored: t.mine.rating, failed: false }])),
  saving: 0,
});

function create(userId: string, album: ScoreSession["album"], tracks: SheetTrack[], readAt: number): ScoreSession {
  const session: ScoreSession = {
    ...fromServer(tracks), userId, album, tracks, readAt, era: keptEra(), view: null,
    unsaved: new Map(), earlier: new Set(), owed: {}, sending: {}, sendingUndo: {}, undoing: {}, waiting: {}, savedAt: {}, after: {}, queues: {}, requests: {},
  };
  const kept = getKept(userId)[album.id]?.tracks ?? {};
  for (const { id, name } of tracks) {
    if (!kept[id]) continue;
    session.owed[id] = kept[id].change;
    session.undoing[id] = kept[id].undo;
    session.after[id] = kept[id].after;
    session.unsaved.set(id, name);
    session.entries[id] = applyChange(session.entries[id], kept[id].change);
    session.server[id] = { ...session.server[id], failed: true };
  }
  return session;
}

/** An undo to try again: less what was changed since, and what wasn't sent. */
const undoAgain = (undo: QueuedUndo, sent: EntryChange, since: EntryChange = {}): QueuedUndo => ({ ...undo, fields: undoFields(undo.fields.filter((f) => f in sent), since) });

/** Shows the page what changed, and keeps whatever the server doesn't have in case you leave. */
function publish(s: ScoreSession, changes: Partial<Shown> = {}) {
  Object.assign(s, changes);
  s.view?.show({ entries: s.entries, server: s.server, saving: s.saving });
  if (s.era !== keptEra()) return;
  const tracks: KeptAlbum["tracks"] = {};
  for (const { id, name } of s.tracks) {
    const change = { ...s.sending[id], ...s.owed[id] };
    if (isEmpty(change)) continue;
    const sent = s.sendingUndo[id];
    const undo = s.undoing[id] ?? (sent && undoAgain(sent, s.sending[id], s.owed[id]));
    tracks[id] = { name, change, ...(undo && { undo }), after: Math.max(s.readAt, s.savedAt[id] ?? 0, s.after[id] ?? 0), failed: s.unsaved.has(id) };
  }
  keepAlbum(s.userId, s.album.id, { title: s.album.title, tracks });
}

const show = (s: ScoreSession, id: string, entry: TrackEntry) => publish(s, { entries: { ...s.entries, [id]: entry } });

/** Try Again for whatever is still waiting. */
const resend = (s: ScoreSession) => [...s.unsaved].forEach(([id, name]) => void sendScore(s, { id, name }, {}, undefined, true));

/** After a save that worked. Changes from an earlier visit wait to be asked for, as the server may hold something newer. */
const resendRecent = (s: ScoreSession) => [...s.unsaved].forEach(([id, name]) => !s.earlier.has(id) && void sendScore(s, { id, name }, {}, undefined, true));

function unsavedNotice(s: ScoreSession, message: string): SaveNotice {
  const names = [...s.unsaved.values()];
  return { kind: "error", trackName: names.length > 1 ? `${names.length} tracks` : names[0], message, retry: () => resend(s) };
}

/** The page opened. Changes from an earlier visit show again, but aren't sent until you say so. */
export function openSession(userId: string, album: ScoreSession["album"], tracks: SheetTrack[], readAt: number, view: View): ScoreSession {
  const key = `${userId} ${album.id}`;
  let s = sessions.get(key);
  if (s?.era === keptEra()) {
    s.view = view;
    takeIn(s, tracks, readAt);
  } else {
    s = create(userId, album, tracks, readAt);
    sessions.set(key, s);
    s.view = view;
    takeKept(s, readAt, 0);
  }
  s.album = album;
  // Including what is still on its way: it could fail after something newer was scored elsewhere.
  s.earlier = new Set(tracks.map((t) => t.id).filter((id) => s.unsaved.has(id) || !isEmpty({ ...s.sending[id], ...s.owed[id] })));
  publish(s);
  if (s.unsaved.size > 0) view.notice(unsavedNotice(s, "Your change was not saved."));
  return s;
}

export function closeSession(s: ScoreSession, view: View) {
  if (s.view === view) s.view = null;
}

/** Lets go of changes the server turns out to hold already. `before`: when it was last read. */
function takeKept(s: ScoreSession, readAt: number, before: number) {
  const had = s.unsaved.size;
  for (const { id, mine } of s.tracks) {
    const owed = s.owed[id] ?? {};
    if (!s.unsaved.has(id) || !isEmpty(s.sending[id] ?? {}) || readAt <= Math.max(before, s.savedAt[id] ?? 0, s.after[id] ?? 0) || !alreadyHeld(mine, owed)) continue;
    s.unsaved.delete(id);
    s.owed[id] = {};
    delete s.undoing[id];
    s.server = { ...s.server, [id]: { stored: mine.rating, failed: false } };
  }
  if (had > 0 && s.unsaved.size === 0) s.view?.notice(null);
}

/** Takes in scores the server sent, which may have changed on another device or in the extension. */
export function takeIn(s: ScoreSession, tracks: SheetTrack[], readAt: number) {
  // Going back can bring up an older copy of the page than the last one seen.
  if (tracks === s.tracks || (readAt < s.readAt && tracks.every((t) => s.entries[t.id]))) return;
  const held = fromServer(tracks);
  const merged = mergeServerScores({
    entries: s.entries,
    held: held.entries,
    readAt,
    savedAt: s.savedAt,
    pending: (id) => ({ ...s.sending[id], ...s.owed[id] }),
  });
  const before = s.readAt;
  s.tracks = tracks;
  s.readAt = Math.max(before, readAt);
  s.entries = merged.entries;
  s.server = {
    ...s.server,
    ...Object.fromEntries(merged.current.map((id) => [id, { stored: held.server[id].stored, failed: s.server[id]?.failed ?? false }])),
  };
  takeKept(s, readAt, before);
  publish(s);
}

/**
 * Shows a change at once and saves it behind, after any save to the same track that is still going.
 * `again` sends what didn't save before even though nothing is new.
 */
export function sendScore(s: ScoreSession, track: { id: string; name: string }, change: EntryChange, undone?: ScoreAction, again = false): Promise<SavedAction | null> {
  const { id, name } = track;
  const { view } = s;
  // Still scoring on an open page, so a sign-out before this didn't go through.
  const era = (s.era = keptEra());
  const before = s.entries[id];
  const changed = changedFields(before, change);
  if (isEmpty(changed) && !(s.unsaved.has(id) && (again || !s.earlier.has(id)))) return Promise.resolve(null);
  s.unsaved.delete(id);
  s.waiting[id] = s.owed[id] ?? {};
  s.owed[id] = { ...s.owed[id], ...changed };
  const queuedUndo = s.undoing[id];
  if (undone) s.undoing[id] = { action: undone, fields: Object.keys(changed) as Field[] };
  else if (queuedUndo) s.undoing[id] = { ...queuedUndo, fields: undoFields(queuedUndo.fields, changed) };
  const request = (s.requests[id] = (s.requests[id] ?? 0) + 1);
  s.saving += 1;
  // A note typed before the score was cleared elsewhere shows again with a new score.
  show(s, id, applyChange(before, { ...s.sending[id], ...s.owed[id] }));

  // Answers with the save that took everything up to here.
  const queue = (s.queues[id] = (s.queues[id] ?? Promise.resolve<TrackSaveResult>({ ok: true })).then(async (previous) => {
    let sent = s.owed[id] ?? {};
    // The save before this one took this change along, or you've signed out since.
    if (isEmpty(sent) || era !== keptEra()) {
      const left = !isEmpty(sent);
      if (left) s.unsaved.set(id, name);
      publish(s, { saving: s.saving - 1, ...(left && { server: { ...s.server, [id]: { ...s.server[id], failed: true } } }) });
      return previous;
    }
    s.sending[id] = sent;
    s.owed[id] = {};
    const retry = () => (s.unsaved.size > 0 ? () => resend(s) : undefined);
    const undo = s.undoing[id];
    delete s.undoing[id];
    s.sendingUndo[id] = undo;
    /** Nothing may be sent: the server couldn't be read first, or someone else has signed in. */
    let blocked = s.earlier.has(id) && !(await signedInAs(s.userId).catch(() => false));
    if (!blocked && undo?.fields.length) {
      const now = await readMyScore(id, s.userId).catch(() => null);
      blocked = !now;
      const check = now && checkUndo(undo.action, undo.fields, sent, now);
      if (check?.refused) {
        sent = s.sending[id] = check.send;
        s.server = { ...s.server, [id]: { stored: now!.rating, failed: false } };
        show(s, id, applyChange(now!, { ...sent, ...s.owed[id] }));
        // The answer to the last save may still be on its way, and is older than this.
        s.view?.refresh();
        if (check.nothingUndone) s.view?.notice({ kind: "error", trackName: name, message: CHANGED_SINCE, retry: retry() });
        if (isEmpty(sent)) {
          delete s.sendingUndo[id];
          publish(s, { saving: s.saving - 1 });
          return { ok: true };
        }
      }
    }
    const data = new FormData();
    data.set("track_id", id);
    data.set("user_id", s.userId);
    data.set("album_id", s.album.id);
    if (sent.rating !== undefined) data.set("rating", sent.rating == null ? "" : String(sent.rating));
    if (sent.replay !== undefined) data.set("replay_value", sent.replay ?? "");
    if (sent.notes !== undefined) data.set("notes", sent.notes);
    const offline: TrackSaveResult = { ok: false, error: "Your change was not saved. Check your connection and try again." };
    const result = blocked || era !== keptEra() ? offline : await saveTrackRating(data).catch(() => offline);
    s.sending[id] = {};
    delete s.sendingUndo[id];
    if (result.savedAt) s.savedAt[id] = result.savedAt;
    const cleared = !result.ok && Boolean(result.cleared);
    if (!result.ok) {
      // An undo that is tried again looks at the server again, less what was changed here meanwhile.
      if (undo && !cleared && !s.undoing[id]) s.undoing[id] = undoAgain(undo, sent, s.owed[id]);
      s.owed[id] = owedAfterFailure(sent, s.owed[id], cleared);
      s.waiting[id] = owedAfterFailure(sent, s.waiting[id], cleared);
    }
    if (result.ok || cleared) s.earlier.delete(id);
    s.saving -= 1;
    s.server = {
      ...s.server,
      [id]: cleared ? { stored: null, failed: false }
        : !result.ok ? { ...s.server[id], failed: true }
        : { stored: sent.rating === undefined ? s.server[id].stored : sent.rating, failed: false },
    };
    if (result.ok) {
      publish(s);
      // Once you've left the page, the others wait for you to try again.
      if (view && s.view === view) resendRecent(s);
      if (s.unsaved.size === 0) s.view?.notice(null);
      else if (s.view === view) s.view?.notice(unsavedNotice(s, "Your change was not saved."));
    } else if (cleared) {
      // With a new score waiting, the next save in line sends it all. Otherwise there is
      // nothing left to send for this track, and Try Again only shows for the others.
      if (isEmpty(s.owed[id])) {
        show(s, id, applyChange(s.entries[id], { rating: null }));
        s.view?.notice({ kind: "error", trackName: name, message: result.error, retry: retry() });
      } else publish(s);
    } else {
      if (request === s.requests[id]) s.unsaved.set(id, name);
      publish(s);
      if (request === s.requests[id]) s.view?.notice(unsavedNotice(s, result.error));
    }
    return result;
  }));
  return queue.then((result) => {
    // Nothing to undo while a newer change is on its way, or once you've left the page.
    if (!result.ok || !view || s.view !== view || request !== s.requests[id]) return null;
    const action = savedAction(result.replaced, s.waiting[id], changed);
    return action && { ...action, request };
  });
}
