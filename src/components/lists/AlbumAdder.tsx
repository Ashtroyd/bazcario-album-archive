"use client";

import { useRef, useState, useTransition } from "react";
import { addAlbumToList, searchAlbumsForList, type AlbumPick } from "@/app/actions/lists";
import { CoverImage } from "@/components/CoverImage";
import { SearchField } from "@/components/ui/SearchField";
import { lostConnection } from "@/lib/lostConnection";
import { cn } from "@/lib/utils";

/** Search the archive and add an album to the end of a list. */
export function AlbumAdder({ listId, existingAlbumIds }: { listId: string; existingAlbumIds: string[] }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AlbumPick[]>([]);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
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
      const found = await searchAlbumsForList(value).catch(lostConnection("Couldn’t search."));
      if (id !== requestId.current) return;
      setResults(Array.isArray(found) ? found : []);
      setMessage(Array.isArray(found) ? null : { text: found.error, bad: true });
    }, 250);
  }

  function add(album: AlbumPick) {
    setMessage(null);
    startTransition(async () => {
      const result = await addAlbumToList(listId, album.id).catch(lostConnection("That album wasn’t added."));
      if (!result.ok) {
        setMessage({ text: result.error, bad: true });
        return;
      }
      setQuery("");
      setResults([]);
      setMessage({ text: `Added ${album.title}` });
    });
  }

  const existing = new Set(existingAlbumIds);
  return (
    <div
      onKeyDown={(e) => {
        if (e.key === "Escape" && results.length > 0) {
          setResults([]);
          document.getElementById("list-album-search")?.focus();
        }
      }}
    >
      <SearchField
        id="list-album-search"
        aria-label="Add an album"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder="Add an album"
      />
      {results.length > 0 ? (
        <ul aria-label="Albums found" className="list-group mt-2.5 [--row-inset:4.5rem]">
          {results.map((album) => {
            const already = existing.has(album.id);
            return (
              <li key={album.id}>
                <button type="button" disabled={pending || already} onClick={() => add(album)} className="list-row disabled:cursor-default disabled:opacity-60">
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
      <p role="status" aria-live="polite" className={cn("mt-2 px-4 text-sm empty:hidden", message?.bad && !pending ? "text-danger" : "text-muted")}>
        {pending ? "Adding…" : (message?.text ?? "")}
      </p>
    </div>
  );
}
