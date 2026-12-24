"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { saveTrackRating, type TrackSaveResult } from "@/app/actions/ratings";
import { readMyScore } from "@/lib/my-track-score";
import { applyChange, changedFields, isEmpty, owedAfterFailure, type EntryChange } from "@/lib/pendingScores";
import { mergeServerScores } from "@/lib/scoreMerge";
import { friendsRevealed } from "@/lib/scoreReveal";
import { CHANGED_SINCE, checkUndo, savedAction, undoChange, undoFields, type Field, type ScoreAction } from "@/lib/undoScore";
import type { SaveNotice, SheetTrack, TrackEntry } from "./types";

/** Something that was saved, for Undo. `request` is its place among the track's saves. */
type SavedAction = ScoreAction & { request: number };

const fromServer = (tracks: SheetTrack[]): Record<string, TrackEntry> => Object.fromEntries(tracks.map((t) => [t.id, t.mine]));

/**
 * Your scores for one album. Changes show at once and save in the background,
 * one at a time per track so a slow save can't overwrite a newer one. Only what you changed
 * here is sent, so a page left open can't undo a newer change from another device. If a save
 * fails, the track keeps what you entered and the message offers to try again; the next save
 * that works sends it too. `save` answers with what it did once the server has the change, so
 * nothing is called saved before that. `undo` puts back what the save really replaced and leaves
 * anything newer alone, so it looks at what the server holds before it sends. A null notice means
 * nothing is waiting any more. Scores you gave on another device or in the extension are taken in
 * whenever the page loads again.
 */
export function useTrackScores(albumId: string, userId: string, tracks: SheetTrack[], readAt: number, onNotice: (notice: SaveNotice | null) => void) {
  const router = useRouter();
  const [entries, setEntries] = useState(() => fromServer(tracks));
  /** What the server holds for each track, and whether the last save to finish failed. */
  const [server, setServer] = useState<Record<string, { stored: number | null; failed: boolean }>>(() =>
    Object.fromEntries(tracks.map((t) => [t.id, { stored: t.mine.rating, failed: false }])),
  );
  const [saving, setSaving] = useState(0);
  const latest = useRef(entries);
  /** Tracks whose latest change the server doesn't have, by id, with their names. */
  const unsaved = useRef(new Map<string, string>());
  /** What you changed on each track that hasn't been sent, or didn't save. */
  const owed = useRef<Record<string, EntryChange>>({});
  /** What is on its way for each track. */
  const sending = useRef<Record<string, EntryChange>>({});
  /** An undo waiting to be sent for each track, and which of the owed changes are its own. */
  const undoing = useRef<Record<string, { action: ScoreAction; fields: readonly Field[] }>>({});
  /** Your own changes the server didn't have yet when you made the latest one on each track. */
  const waiting = useRef<Record<string, EntryChange>>({});
  /** When the server took the last save to each track, on its own clock. */
  const savedAt = useRef<Record<string, number>>({});
  const seen = useRef(tracks);
  const queues = useRef<Record<string, Promise<TrackSaveResult>>>({});
  const requests = useRef<Record<string, number>>({});
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const show = useCallback((id: string, entry: TrackEntry) => {
    latest.current = { ...latest.current, [id]: entry };
    setEntries(latest.current);
  }, []);

  // Before the browser paints, so a friend's scores never open up beside an old count of yours.
  useLayoutEffect(() => {
    if (seen.current === tracks) return;
    const merged = mergeServerScores({
      entries: latest.current,
      held: fromServer(tracks),
      readAt,
      savedAt: savedAt.current,
      pending: (id) => ({ ...sending.current[id], ...owed.current[id] }),
    });
    seen.current = tracks;
    if (merged.current.length === 0) return;
    latest.current = merged.entries;
    setEntries(merged.entries);
    const stored = new Map(tracks.map((t) => [t.id, t.mine.rating]));
    setServer((now) => ({
      ...now,
      ...Object.fromEntries(merged.current.map((id) => [id, { stored: stored.get(id) ?? null, failed: now[id]?.failed ?? false }])),
    }));
  }, [tracks, readAt]);

  const save = useCallback(
    function send(track: { id: string; name: string }, change: EntryChange, undone?: ScoreAction): Promise<SavedAction | null> {
      const { id, name } = track;
      const before = latest.current[id];
      const changed = changedFields(before, change);
      if (isEmpty(changed) && !unsaved.current.has(id)) return Promise.resolve(null);
      unsaved.current.delete(id);
      waiting.current[id] = owed.current[id] ?? {};
      owed.current[id] = { ...owed.current[id], ...changed };
      const queuedUndo = undoing.current[id];
      if (undone) undoing.current[id] = { action: undone, fields: Object.keys(changed) as Field[] };
      else if (queuedUndo) undoing.current[id] = { ...queuedUndo, fields: undoFields(queuedUndo.fields, changed) };
      // A note typed before the score was cleared elsewhere shows again with a new score.
      show(id, applyChange(before, { ...sending.current[id], ...owed.current[id] }));
      const request = (requests.current[id] = (requests.current[id] ?? 0) + 1);
      setSaving((n) => n + 1);

      // Answers with the save that took everything up to here.
      const queue = (queues.current[id] = (queues.current[id] ?? Promise.resolve<TrackSaveResult>({ ok: true })).then(async (previous) => {
        let sent = owed.current[id] ?? {};
        // The save before this one took this change along.
        if (isEmpty(sent)) {
          if (mounted.current) setSaving((n) => n - 1);
          return previous;
        }
        sending.current[id] = sent;
        owed.current[id] = {};
        /** Try Again for whatever is still waiting, if anything is. */
        const resend = () => [...unsaved.current].forEach(([other, title]) => send({ id: other, name: title }, {}));
        const retry = () => (unsaved.current.size > 0 ? resend : undefined);
        const undo = undoing.current[id];
        delete undoing.current[id];
        let unread = false;
        if (undo?.fields.length) {
          const now = await readMyScore(id, userId).catch(() => null);
          unread = !now;
          const check = now && checkUndo(undo.action, undo.fields, sent, now);
          if (check?.refused) {
            sent = sending.current[id] = check.send;
            if (mounted.current) {
              show(id, applyChange(now!, { ...sent, ...owed.current[id] }));
              setServer((all) => ({ ...all, [id]: { stored: now!.rating, failed: false } }));
              // The answer to the last save may still be on its way, and is older than this.
              router.refresh();
              if (check.nothingUndone) onNotice({ kind: "error", trackName: name, message: CHANGED_SINCE, retry: retry() });
            }
            if (isEmpty(sent)) {
              if (mounted.current) setSaving((n) => n - 1);
              return { ok: true };
            }
          }
        }
        const data = new FormData();
        data.set("track_id", id);
        data.set("album_id", albumId);
        if (sent.rating !== undefined) data.set("rating", sent.rating == null ? "" : String(sent.rating));
        if (sent.replay !== undefined) data.set("replay_value", sent.replay ?? "");
        if (sent.notes !== undefined) data.set("notes", sent.notes);
        const offline: TrackSaveResult = { ok: false, error: "Your change was not saved. Check your connection and try again." };
        const result = unread ? offline : await saveTrackRating(data).catch(() => offline);
        sending.current[id] = {};
        if (result.savedAt) savedAt.current[id] = result.savedAt;
        const cleared = !result.ok && Boolean(result.cleared);
        if (!result.ok) {
          // An undo that is tried again looks at the server again, less what was changed here meanwhile.
          if (undo && !cleared && !undoing.current[id]) undoing.current[id] = { ...undo, fields: undoFields(undo.fields.filter((f) => f in sent), owed.current[id]) };
          owed.current[id] = owedAfterFailure(sent, owed.current[id], cleared);
          waiting.current[id] = owedAfterFailure(sent, waiting.current[id], cleared);
        }
        if (!mounted.current) return result;
        setSaving((n) => n - 1);
        setServer((now) => {
          if (cleared) return { ...now, [id]: { stored: null, failed: false } };
          if (!result.ok) return { ...now, [id]: { ...now[id], failed: true } };
          return { ...now, [id]: { stored: sent.rating === undefined ? now[id].stored : sent.rating, failed: false } };
        });
        if (result.ok) {
          resend();
          onNotice(null);
        } else if (cleared) {
          // With a new score waiting, the next save in line sends it all. Otherwise there is
          // nothing left to send for this track, and Try Again only shows for the others.
          if (isEmpty(owed.current[id])) {
            show(id, applyChange(latest.current[id], { rating: null }));
            onNotice({ kind: "error", trackName: name, message: result.error, retry: retry() });
          }
        } else if (request === requests.current[id]) {
          unsaved.current.set(id, name);
          const count = unsaved.current.size;
          onNotice({ kind: "error", trackName: count > 1 ? `${count} tracks` : name, message: result.error, retry: resend });
        }
        return result;
      }));
      return queue.then((result) => {
        // Nothing to undo while a newer change is on its way.
        if (!result.ok || !mounted.current || request !== requests.current[id]) return null;
        const action = savedAction(result.replaced, waiting.current[id], changed);
        return action && { ...action, request };
      });
    },
    [albumId, userId, onNotice, router, show],
  );

  /** Takes back what a save did, apart from anything that has changed since. */
  const undo = useCallback(
    (track: { id: string; name: string }, action: SavedAction) => {
      // A cleared track only changes by being scored again, even if it's blank again now.
      const again = action.after.rating == null && action.request !== requests.current[track.id];
      const change = again ? {} : undoChange(action, latest.current[track.id]);
      if (isEmpty(change)) onNotice({ kind: "error", trackName: track.name, message: CHANGED_SINCE });
      else void save(track, change, action);
    },
    [onNotice, save],
  );

  /** Your score has earned friends' scores for this track. An unsaved one hasn't. */
  const revealed = (id: string) => friendsRevealed({ entered: entries[id].rating, ...server[id] });

  return { entries, save, undo, saving: saving > 0, revealed };
}
