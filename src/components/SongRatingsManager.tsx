"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  deleteSongRating,
  restoreSongRating,
} from "@/app/actions/songs";
import { CoverImage } from "@/components/CoverImage";
import type { SongWithMyRating } from "@/lib/types";
import {
  fromRating,
  fromSearch,
  type SearchSong,
  type EditableSong,
  type RemovedSong,
  type RemovalNotice,
} from "@/components/song-ratings/types";
import { SongRatingEditor } from "@/components/song-ratings/SongRatingEditor";

export function SongRatingsManager({ ratings }: { ratings: SongWithMyRating[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchSong[]>([]);
  const [draft, setDraft] = useState<EditableSong | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hiddenSongIds, setHiddenSongIds] = useState<Set<string>>(() => new Set());
  const [restoredSongs, setRestoredSongs] = useState<RemovedSong[]>([]);
  const [notice, setNotice] = useState<RemovalNotice | null>(null);
  const [restoring, setRestoring] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    abortRef.current?.abort();
  }, []);

  function showNotice(next: RemovalNotice, duration = 6000) {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setNotice(next);
    noticeTimerRef.current = setTimeout(() => {
      setNotice(null);
      router.refresh();
    }, duration);
  }

  async function removeSong(song: EditableSong) {
    if (!song.songId) return { ok: false as const, error: "This song could not be removed." };

    const index = visibleSongs.findIndex((item) => item.songId === song.songId);
    const result = await deleteSongRating(song.songId);
    if (!result.ok) return result;

    setHiddenSongIds((current) => new Set(current).add(song.songId!));
    showNotice({ kind: "removed", removed: { song, index: Math.max(index, 0) } });
    return { ok: true as const };
  }

  async function undoRemoval(removed: RemovedSong) {
    const songId = removed.song.songId;
    if (!songId || restoring) return;

    setRestoring(true);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    const result = await restoreSongRating({
      songId,
      rating: removed.song.rating!,
      replayValue: removed.song.replayValue,
      notes: removed.song.notes,
    });
    setRestoring(false);

    if (!result.ok) {
      showNotice({ kind: "error", message: result.error }, 7000);
      return;
    }

    setHiddenSongIds((current) => {
      const next = new Set(current);
      next.delete(songId);
      return next;
    });
    setRestoredSongs((current) => [
      ...current.filter(({ song }) => song.songId !== songId),
      removed,
    ]);
    showNotice({ kind: "restored", title: removed.song.title }, 4000);
    router.refresh();
  }

  function search(value: string) {
    setQuery(value);
    setSearchError(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();
    if (value.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }

    timerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      setSearching(true);
      try {
        const response = await fetch(
          `/api/single-songs/search?q=${encodeURIComponent(value)}`,
          { signal: controller.signal },
        );
        const body = (await response.json()) as { results?: SearchSong[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Search failed");
        setResults(body.results ?? []);
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setResults([]);
          setSearchError("Could not search Apple Music right now.");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
  }

  function choose(song: SearchSong) {
    setDraft(fromSearch(song));
    setQuery("");
    setResults([]);
    setSearchError(null);
  }

  const baseSongs = ratings.map(fromRating);
  const visibleSongs = [...baseSongs];
  for (const restored of restoredSongs) {
    if (restored.song.songId && visibleSongs.some((song) => song.songId === restored.song.songId)) continue;
    visibleSongs.splice(Math.min(restored.index, visibleSongs.length), 0, restored.song);
  }
  const displayedSongs = visibleSongs.filter((song) => !song.songId || !hiddenSongIds.has(song.songId));

  return (
    <div className="space-y-5">
      <div className="relative">
        <label htmlFor="single-song-search" className="label">Find a song</label>
        <input
          id="single-song-search"
          value={query}
          onChange={(event) => search(event.target.value)}
          placeholder="Song or artist…"
          autoComplete="off"
          className="input pr-24"
        />
        <span className="pointer-events-none absolute top-9 right-3 text-xs text-muted">
          {searching ? "Searching…" : "Apple Music"}
        </span>
        {results.length > 0 ? (
          <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-[0_16px_36px_rgba(38,37,33,0.18)]">
            {results.map((song) => (
              <li key={song.id}>
                <button
                  type="button"
                  onClick={() => choose(song)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-ivory focus-visible:bg-ivory"
                >
                  <CoverImage url={song.coverUrl} alt="" className="h-11 w-11 shrink-0 rounded-lg" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">{song.title}</span>
                    <span className="block truncate text-xs text-muted">{song.artist}{song.albumTitle ? ` · ${song.albumTitle}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {searchError ? <p role="status" className="mt-1 text-xs text-accent">{searchError}</p> : null}
      </div>

      {draft ? <SongRatingEditor key={draft.trackKey} song={draft} isNew onCancel={() => setDraft(null)} /> : null}

      {displayedSongs.length === 0 && !draft ? (
        <div className="card text-center text-sm text-muted">
          No standalone song ratings yet. Search above to score the first one.
        </div>
      ) : (
        <div className="space-y-3">
          {displayedSongs.map((song) => (
            <SongRatingEditor key={song.songId} song={song} onRemove={removeSong} />
          ))}
        </div>
      )}

      {notice ? (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="rating-save-toast fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] left-4 z-50 overflow-hidden rounded-xl border border-white/10 bg-ink text-paper shadow-[0_18px_55px_rgba(38,37,33,0.3)] sm:right-6 sm:bottom-6 sm:left-auto sm:w-96"
        >
          <div className="flex items-center gap-3 px-4 py-3.5">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full border border-accent/55 bg-accent/15 text-accent">
              <span className="size-2 rounded-full bg-current" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold tracking-[0.14em] text-paper/60 uppercase">
                {notice.kind === "removed" ? "Rating removed" : notice.kind === "restored" ? "Rating restored" : "Restore interrupted"}
              </p>
              <p className="truncate text-sm font-medium">
                {notice.kind === "removed" ? notice.removed.song.title : notice.kind === "restored" ? notice.title : notice.message}
              </p>
            </div>
            {notice.kind === "removed" ? (
              <button
                type="button"
                onClick={() => undoRemoval(notice.removed)}
                disabled={restoring}
                className="shrink-0 rounded-full border border-paper/25 px-3 py-1.5 text-xs font-semibold text-paper transition hover:border-paper/50 hover:bg-paper/10 disabled:opacity-60"
              >
                {restoring ? "Restoring…" : "Undo"}
              </button>
            ) : null}
          </div>
          {notice.kind === "removed" ? <div aria-hidden="true" className="rating-save-toast-timer h-0.5 origin-left bg-accent" /> : null}
        </div>
      ) : null}
    </div>
  );
}
