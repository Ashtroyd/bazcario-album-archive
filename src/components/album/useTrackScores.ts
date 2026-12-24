"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { saveTrackRating } from "@/app/actions/ratings";
import { mergeServerScores, sameEntry } from "@/lib/scoreMerge";
import { friendsRevealed } from "@/lib/scoreReveal";
import type { SaveNotice, SheetTrack, TrackEntry } from "./types";

const fromServer = (tracks: SheetTrack[]): Record<string, TrackEntry> => Object.fromEntries(tracks.map((t) => [t.id, t.mine]));

/**
 * Your scores for one album. Changes show at once and save in the background,
 * one at a time per track so a slow save can't overwrite a newer one. If a save fails,
 * the track keeps what you entered and the message offers to try again; the next save that
 * works sends it too. `save` answers true once the server has the change, so nothing is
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
  /** How many saves are on their way for each track. */
  const sending = useRef<Record<string, number>>({});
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
      unsaved: (id) => unsaved.current.has(id) || Boolean(sending.current[id]),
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
    function send(track: { id: string; name: string }, change: Partial<TrackEntry>): Promise<boolean> {
      const { id, name } = track;
      const before = latest.current[id];
      const next = { ...before, ...change };
      if (sameEntry(before, next) && !unsaved.current.has(id)) return Promise.resolve(false);
      unsaved.current.delete(id);
      show(id, next);
      const request = (requests.current[id] = (requests.current[id] ?? 0) + 1);
      sending.current[id] = (sending.current[id] ?? 0) + 1;
      setSaving((n) => n + 1);

      return (queues.current[id] = (queues.current[id] ?? Promise.resolve(true)).then(async () => {
        const data = new FormData();
        data.set("track_id", id);
        data.set("album_id", albumId);
        data.set("rating", next.rating == null ? "" : String(next.rating));
        data.set("replay_value", next.replay ?? "");
        data.set("notes", next.notes);
        const result = await saveTrackRating(data).catch(() => ({
          ok: false as const,
          error: "Your change was not saved. Check your connection and try again.",
        }));
        sending.current[id] -= 1;
        if (!mounted.current) return false;
        setSaving((n) => n - 1);
        setServer((now) => ({ ...now, [id]: result.ok ? { stored: next.rating, failed: false } : { ...now[id], failed: true } }));
        const resend = () => [...unsaved.current].forEach(([other, title]) => send({ id: other, name: title }, {}));
        if (result.ok) {
          resend();
          onNotice(null);
        } else if (request === requests.current[id]) {
          unsaved.current.set(id, name);
          const count = unsaved.current.size;
          onNotice({ kind: "error", trackName: count > 1 ? `${count} tracks` : name, message: result.error, retry: resend });
        }
        // False too when a newer change is on its way.
        return result.ok && request === requests.current[id];
      }));
    },
    [albumId, onNotice, show],
  );

  /** Your score has earned friends' scores for this track. An unsaved one hasn't. */
  const revealed = (id: string) => friendsRevealed({ entered: entries[id].rating, ...server[id] });

  return { entries, save, saving: saving > 0, revealed };
}
