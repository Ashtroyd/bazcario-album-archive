"use client";

import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { EntryChange } from "@/lib/pendingScores";
import { isEmpty } from "@/lib/pendingScores";
import { friendsRevealed } from "@/lib/scoreReveal";
import { CHANGED_SINCE, undoChange, type ScoreAction } from "@/lib/undoScore";
import { closeSession, fromServer, openSession, sendScore, takeIn, type SavedAction, type ScoreSession, type View } from "./scoreSession";
import type { SaveNotice, SheetTrack } from "./types";

/**
 * Your scores for one album. Changes show at once and save in the background,
 * one at a time per track so a slow save can't overwrite a newer one. Only what you changed
 * here is sent, so a page left open can't undo a newer change from another device. If a save
 * fails, the track keeps what you entered and the message offers to try again; the next save
 * that works sends it too. `save` answers with what it did once the server has the change, so
 * nothing is called saved before that. `undo` puts back what the save really replaced and leaves
 * anything newer alone, so it looks at what the server holds before it sends. A null notice means
 * nothing is waiting any more. Scores you gave on another device or in the extension are taken in
 * whenever the page loads again. The saves live in `scoreSession.ts`, which outlasts the page:
 * what didn't save before you left is here again when you come back.
 */
export function useTrackScores(album: { id: string; title: string }, userId: string, tracks: SheetTrack[], readAt: number, onNotice: (notice: SaveNotice | null) => void) {
  const router = useRouter();
  const [shown, setShown] = useState(() => fromServer(tracks));
  const session = useRef<ScoreSession | null>(null);
  const { id: albumId, title } = album;

  // Before the browser paints, so a friend's scores never open up beside an old count of yours.
  // The first render only uses the page's own data, as the server did.
  useLayoutEffect(() => {
    const view: View = { show: setShown, notice: onNotice, refresh: () => router.refresh() };
    const opened = (session.current = openSession(userId, { id: albumId, title }, tracks, readAt, view));
    return () => closeSession(opened, view);
    // Later answers from the server are taken in below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [albumId, title, userId, onNotice, router]);

  useLayoutEffect(() => {
    if (session.current) takeIn(session.current, tracks, readAt);
  }, [tracks, readAt]);

  const save = useCallback(
    (track: { id: string; name: string }, change: EntryChange, undone?: ScoreAction): Promise<SavedAction | null> =>
      session.current ? sendScore(session.current, track, change, undone) : Promise.resolve(null),
    [],
  );

  /** Takes back what a save did, apart from anything that has changed since. */
  const undo = useCallback(
    (track: { id: string; name: string }, action: SavedAction) => {
      const s = session.current;
      if (!s) return;
      // A cleared track only changes by being scored again, even if it's blank again now.
      const again = action.after.rating == null && action.request !== s.requests[track.id];
      const change = again ? {} : undoChange(action, s.entries[track.id]);
      if (isEmpty(change)) onNotice({ kind: "error", trackName: track.name, message: CHANGED_SINCE });
      else void save(track, change, action);
    },
    [onNotice, save],
  );

  /** Your score has earned friends' scores for this track. An unsaved one hasn't. */
  const revealed = (id: string) => friendsRevealed({ entered: shown.entries[id].rating, ...shown.server[id] });

  return { entries: shown.entries, save, undo, saving: shown.saving > 0, revealed };
}
