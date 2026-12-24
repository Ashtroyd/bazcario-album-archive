"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { saveTrackRating, type TrackSaveResult } from "@/app/actions/ratings";
import { applyChange, changedFields, isEmpty, owedAfterFailure, type EntryChange } from "@/lib/pendingScores";
import { mergeServerScores } from "@/lib/scoreMerge";
import { friendsRevealed } from "@/lib/scoreReveal";
import type { SaveNotice, SheetTrack, TrackEntry } from "./types";

const fromServer = (tracks: SheetTrack[]): Record<string, TrackEntry> => Object.fromEntries(tracks.map((t) => [t.id, t.mine]));

/**
 * Your scores for one album. Changes show at once and save in the background,
 * one at a time per track so a slow save can't overwrite a newer one. Only what you changed
 * here is sent, so a page left open can't undo a newer change from another device. If a save
 * fails, the track keeps what you entered and the message offers to try again; the next save
 * that works sends it too. `save` answers true once the server has the change, so nothing is
 * called saved before that. A null notice means nothing is waiting any more. Scores you gave
 * on another device or in the extension are taken in whenever the page loads again.
 */
export function useTrackScores(albumId: string, tracks: SheetTrack[], onNotice: (notice: SaveNotice | null) => void) {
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
  const seen = useRef(tracks);
  const queues = useRef<Record<string, Promise<boolean>>>({});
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
      before: fromServer(seen.current),
      after: fromServer(tracks),
      pending: (id) => ({ ...sending.current[id], ...owed.current[id] }),
    });
    seen.current = tracks;
    if (merged.news.length === 0) return;
    latest.current = merged.entries;
    setEntries(merged.entries);
    const stored = new Map(tracks.map((t) => [t.id, t.mine.rating]));
    setServer((now) => ({
      ...now,
      ...Object.fromEntries(merged.news.map((id) => [id, { stored: stored.get(id) ?? null, failed: now[id]?.failed ?? false }])),
    }));
  }, [tracks]);

  const save = useCallback(
    function send(track: { id: string; name: string }, change: EntryChange): Promise<boolean> {
      const { id, name } = track;
      const before = latest.current[id];
      const changed = changedFields(before, change);
      if (isEmpty(changed) && !unsaved.current.has(id)) return Promise.resolve(false);
      unsaved.current.delete(id);
      owed.current[id] = { ...owed.current[id], ...changed };
      // A note typed before the score was cleared elsewhere shows again with a new score.
      show(id, applyChange(before, { ...sending.current[id], ...owed.current[id] }));
      const request = (requests.current[id] = (requests.current[id] ?? 0) + 1);
      setSaving((n) => n + 1);

      // Answers whether the server has everything up to here.
      const queue = (queues.current[id] = (queues.current[id] ?? Promise.resolve(true)).then(async (saved) => {
        const sent = owed.current[id] ?? {};
        // The save before this one took this change along.
        if (isEmpty(sent)) {
          if (mounted.current) setSaving((n) => n - 1);
          return saved;
        }
        sending.current[id] = sent;
        owed.current[id] = {};
        const data = new FormData();
        data.set("track_id", id);
        data.set("album_id", albumId);
        if (sent.rating !== undefined) data.set("rating", sent.rating == null ? "" : String(sent.rating));
        if (sent.replay !== undefined) data.set("replay_value", sent.replay ?? "");
        if (sent.notes !== undefined) data.set("notes", sent.notes);
        const result: TrackSaveResult = await saveTrackRating(data).catch(() => ({
          ok: false,
          error: "Your change was not saved. Check your connection and try again.",
        }));
        sending.current[id] = {};
        const cleared = !result.ok && Boolean(result.cleared);
        if (!result.ok) owed.current[id] = owedAfterFailure(sent, owed.current[id], cleared);
        if (!mounted.current) return result.ok;
        setSaving((n) => n - 1);
        setServer((now) => {
          if (cleared) return { ...now, [id]: { stored: null, failed: false } };
          if (!result.ok) return { ...now, [id]: { ...now[id], failed: true } };
          return { ...now, [id]: { stored: sent.rating === undefined ? now[id].stored : sent.rating, failed: false } };
        });
        const resend = () => [...unsaved.current].forEach(([other, title]) => send({ id: other, name: title }, {}));
        if (result.ok) {
          resend();
          onNotice(null);
        } else if (cleared) {
          // With a new score waiting, the next save in line sends it all. Otherwise there is
          // nothing left to send for this track, and Try Again only sends the others.
          if (isEmpty(owed.current[id])) {
            show(id, applyChange(latest.current[id], { rating: null }));
            onNotice({ kind: "error", trackName: name, message: result.error, retry: resend });
          }
        } else if (request === requests.current[id]) {
          unsaved.current.set(id, name);
          const count = unsaved.current.size;
          onNotice({ kind: "error", trackName: count > 1 ? `${count} tracks` : name, message: result.error, retry: resend });
        }
        return result.ok;
      }));
      // False too when a newer change is on its way.
      return queue.then((saved) => saved && mounted.current && request === requests.current[id]);
    },
    [albumId, onNotice, show],
  );

  /** Your score has earned friends' scores for this track. An unsaved one hasn't. */
  const revealed = (id: string) => friendsRevealed({ entered: entries[id].rating, ...server[id] });

  return { entries, save, saving: saving > 0, revealed };
}
