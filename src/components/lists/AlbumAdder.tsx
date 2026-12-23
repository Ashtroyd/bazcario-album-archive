"use client";

import { useRef, useState, useTransition } from "react";
import { addAlbumToList, searchAlbumsForList, type AlbumPick } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";
import { IconPlus } from "@/components/icons";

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
    <div
      className="relative z-10"
      onKeyDown={(e) => {
        if (e.key === "Escape" && results.length > 0) {
          setResults([]);
          document.getElementById("list-album-search")?.focus();
        }
      }}
    >
      <IconPlus size={18} className="pointer-events-none absolute top-[0.8125rem] left-3.5 text-muted" />
      <input
        id="list-album-search"
        type="search"
        aria-label="Add an album"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder="Add an album"
        autoComplete="off"
        className="input pl-10"
      />
      {results.length > 0 ? (
        <ul aria-label="Albums found" className="menu absolute z-20 mt-2 max-h-96 w-full overflow-auto overscroll-contain">
          {results.map((album) => {
            const already = existing.has(album.id);
            return (
              <li key={album.id}>
                <button type="button" disabled={pending || already} onClick={() => add(album)} className="menu-item py-1.5 disabled:cursor-default disabled:opacity-60">
                  <CoverImage url={album.cover_image_url} alt="" className="size-11 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{album.title}</span>
                    <span className="block truncate text-sm text-muted lg:text-xs">{album.artist}</span>
                  </span>
                  {already ? <span className="shrink-0 text-xs text-muted">On this list</span> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <p role="status" aria-live="polite" className="mt-1.5 min-h-5 px-4 text-sm text-muted">
        {pending ? "Adding…" : message ?? ""}
      </p>
    </div>
  );
}
