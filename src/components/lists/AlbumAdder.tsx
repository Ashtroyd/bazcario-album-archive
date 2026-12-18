"use client";

import { useRef, useState, useTransition } from "react";
import { addAlbumToList, searchAlbumsForList, type AlbumPick } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";

/** Search the archive and add an album to the end of a list. */
export function AlbumAdder({ listId, existingAlbumIds }: { listId: string; existingAlbumIds: string[] }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AlbumPick[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestId = useRef(0);

  function search(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      const id = ++requestId.current;
      const found = await searchAlbumsForList(value);
      if (id === requestId.current) setResults(found);
    }, 250);
  }

  function add(album: AlbumPick) {
    setMessage(null);
    startTransition(async () => {
      const result = await addAlbumToList(listId, album.id);
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setQuery("");
      setResults([]);
      setMessage(`Added ${album.title}`);
    });
  }

  const existing = new Set(existingAlbumIds);
  return (
    <div className="relative">
      <label htmlFor="list-album-search" className="label">Add an album</label>
      <input
        id="list-album-search"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder="Search albums in the archive…"
        autoComplete="off"
        className="input"
      />
      {results.length > 0 ? (
        <ul className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-line bg-surface p-1 shadow-[0_16px_36px_rgba(38,37,33,0.18)]">
          {results.map((album) => {
            const already = existing.has(album.id);
            return (
              <li key={album.id}>
                <button
                  type="button"
                  disabled={pending || already}
                  onClick={() => add(album)}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition hover:bg-ivory focus-visible:bg-ivory disabled:opacity-60"
                >
                  <CoverImage url={album.cover_image_url} alt="" className="h-10 w-10 shrink-0 rounded-md" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{album.title}</span>
                    <span className="block truncate text-xs text-muted">{album.artist}</span>
                  </span>
                  {already ? <span className="text-xs text-muted">On list</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p role="status" aria-live="polite" className="mt-1 min-h-4 text-xs text-muted">
        {pending ? "Adding…" : message ?? ""}
      </p>
    </div>
  );
}
