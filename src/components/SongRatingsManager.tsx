"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  deleteSongRating,
  restoreSongRating,
} from "@/app/actions/songs";
import { CoverImage } from "@/components/CoverImage";
import { IconSearch } from "@/components/icons";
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
      <div
        className="relative z-10"
        onKeyDown={(event) => {
          if (event.key === "Escape" && results.length > 0) {
            setResults([]);
            document.getElementById("single-song-search")?.focus();
          }
        }}
      >
        <IconSearch size={18} className="pointer-events-none absolute top-[0.8125rem] left-3.5 text-muted" />
        <input
          id="single-song-search"
          type="search"
          aria-label="Find a song to score"
          value={query}
          onChange={(event) => search(event.target.value)}
          placeholder="Find a song on Apple Music"
          autoComplete="off"
          enterKeyHint="search"
          className="input pl-10"
        />
        {results.length > 0 ? (
          <ul aria-label="Songs found" className="menu absolute z-20 mt-2 max-h-96 w-full overflow-auto overscroll-contain">
            {results.map((song) => (
              <li key={song.id}>
                <button type="button" onClick={() => choose(song)} className="menu-item py-1.5">
                  <CoverImage url={song.coverUrl} alt="" className="size-11 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{song.title}</span>
                    <span className="block truncate text-sm text-muted lg:text-xs">{song.artist}{song.albumTitle ? `, ${song.albumTitle}` : ""}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p role="status" className={`px-4 text-sm ${searchError ? "text-danger" : "text-muted"} ${searchError || searching ? "mt-1.5" : ""}`}>
          {searchError ?? (searching ? "Searching…" : "")}
        </p>
      </div>

      {draft ? <SongRatingEditor key={draft.trackKey} song={draft} isNew onCancel={() => setDraft(null)} /> : null}

      {displayedSongs.length > 0 ? (
        <ul className="list-group [--row-inset:4.75rem]">
          {displayedSongs.map((song) => (
            <li key={song.songId}>
              <SongRatingEditor song={song} onRemove={removeSong} />
            </li>
          ))}
        </ul>
      ) : draft ? null : (
        <section className="surface-panel px-6 py-9 text-center">
          <h2 className="section-title">No Songs Scored Yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">Search above to score the first one.</p>
        </section>
      )}

      {notice ? (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="rating-save-toast fixed right-(--gutter) left-(--gutter) z-50 overflow-hidden bg-ink text-paper shadow-(--shadow-float) sm:left-auto sm:w-96"
        >
          <div className="flex min-h-14 items-center gap-3 px-4 py-2">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-paper/75">
                {notice.kind === "removed" ? "Rating removed" : notice.kind === "restored" ? "Rating restored" : "That wasn’t restored"}
              </p>
              <p className="truncate text-sm font-semibold">
                {notice.kind === "removed" ? notice.removed.song.title : notice.kind === "restored" ? notice.title : notice.message}
              </p>
            </div>
            {notice.kind === "removed" ? (
              <button
                type="button"
                onClick={() => undoRemoval(notice.removed)}
                disabled={restoring}
                className="btn shrink-0 bg-paper/15 text-paper hover:bg-paper/25"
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
