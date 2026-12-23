"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { saveTrackRating } from "@/app/actions/ratings";
import type { SaveNotice, SheetTrack, TrackEntry } from "./types";

const same = (a: TrackEntry, b: TrackEntry) => a.rating === b.rating && a.replay === b.replay && a.notes === b.notes;

/**
 * Your scores for one album. Changes show at once and save in the background,
 * one at a time per track so a slow save can't overwrite a newer one. If a save
 * fails, that track goes back to the last value the server confirmed.
 */
export function useTrackScores(albumId: string, tracks: SheetTrack[], onNotice: (notice: SaveNotice) => void) {
  const [entries, setEntries] = useState<Record<string, TrackEntry>>(() => Object.fromEntries(tracks.map((t) => [t.id, t.mine])));
  const [saving, setSaving] = useState(0);
  const latest = useRef(entries);
  const confirmed = useRef(entries);
  const queues = useRef<Record<string, Promise<void>>>({});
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

  const save = useCallback(
    (track: { id: string; name: string }, change: Partial<TrackEntry>) => {
      const { id, name } = track;
      const before = latest.current[id];
      const next = { ...before, ...change };
      if (same(before, next)) return;
      show(id, next);
      const request = (requests.current[id] = (requests.current[id] ?? 0) + 1);
      setSaving((n) => n + 1);

      queues.current[id] = (queues.current[id] ?? Promise.resolve()).then(async () => {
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
        if (result.ok) confirmed.current = { ...confirmed.current, [id]: next };
        if (!mounted.current) return;
        setSaving((n) => n - 1);
        if (!result.ok && request === requests.current[id]) {
          show(id, confirmed.current[id]);
          onNotice({ kind: "error", trackName: name, message: result.error });
        }
      });
    },
    [albumId, onNotice, show],
  );

  return { entries, save, saving: saving > 0 };
}
