"use client";

import { useRef, useState, useTransition } from "react";
import { createAlbum, lookupCover } from "@/app/actions/albums";
import { ActionForm } from "@/components/ui/ActionForm";
import { lostConnection } from "@/lib/lostConnection";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { IconPlus, IconX } from "@/components/icons";
import { SearchField } from "@/components/ui/SearchField";

type Suggestion = {
  id: number;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  coverUrl: string | null;
};

export function AddAlbumForm() {
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [year, setYear] = useState("");
  const [genre, setGenre] = useState("");
  const [tracks, setTracks] = useState<string[]>(["", "", ""]);
  // Track lengths from Apple Music (ms), kept in step with `tracks`.
  const [lengths, setLengths] = useState<(number | null)[]>([null, null, null]);
  const [cover, setCover] = useState<string | null>(null);

  // Apple Music search
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [loadingPick, setLoadingPick] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Manual cover fallback
  const [fetching, startFetch] = useTransition();
  const [fetchMsg, setFetchMsg] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const setTrack = (i: number, v: string) =>
    setTracks((ts) => ts.map((t, idx) => (idx === i ? v : t)));
  const addTrack = () => {
    setTracks((ts) => [...ts, ""]);
    setLengths((ls) => [...ls, null]);
  };
  const removeTrack = (i: number) => {
    if (tracks.length <= 1) return;
    setTracks((ts) => ts.filter((_, idx) => idx !== i));
    setLengths((ls) => ls.filter((_, idx) => idx !== i));
  };

  function onQueryChange(v: string) {
    setQuery(v);
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    timer.current = setTimeout(() => search(v), 300);
  }

  async function search(v: string) {
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/albums/search?q=${encodeURIComponent(v)}`);
      const data = await res.json();
      setSuggestions(data.results ?? []);
      setOpen(true);
    } catch {
      setSuggestions([]);
    } finally {
      setSearching(false);
    }
  }

  async function pick(s: Suggestion) {
    setOpen(false);
    setQuery("");
    setSuggestions([]);
    setLoadingPick(true);
    // Fill immediately from the suggestion, then enrich with the track list.
    setTitle(s.title);
    setArtist(s.artist);
    setYear(s.year ? String(s.year) : "");
    setGenre(s.genre ?? "");
    setCover(s.coverUrl ?? null);
    try {
      const res = await fetch(`/api/albums/lookup?id=${s.id}`);
      const data = await res.json();
      const album = data.album as (Suggestion & { tracks: string[]; trackLengths?: (number | null)[] }) | null;
      if (album) {
        setTitle(album.title || s.title);
        setArtist(album.artist || s.artist);
        setYear(album.year ? String(album.year) : "");
        setGenre(album.genre ?? "");
        setCover(album.coverUrl ?? s.coverUrl ?? null);
        if (album.tracks?.length) {
          setTracks(album.tracks);
          setLengths(album.tracks.map((_, i) => album.trackLengths?.[i] ?? null));
        }
      }
    } catch {
      /* keep the basic suggestion data */
    } finally {
      setLoadingPick(false);
    }
  }

  function fetchCover() {
    setFetchMsg(null);
    startFetch(async () => {
      const url = await lookupCover(title, artist).catch(lostConnection("Couldn’t look for a cover."));
      if (url && typeof url === "object") setFetchMsg(url.error);
      else if (url) setCover(url);
      else setFetchMsg("No cover found. Try choosing a picture.");
    });
  }

  return (
    <ActionForm action={createAlbum} problem="The album wasn’t created." className="space-y-5">
      {/* Apple Music search */}
      <div className="relative">
        <SearchField
          aria-label="Search Apple Music"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            // Return searches; it doesn't create the album.
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            search(query);
          }}
          placeholder="Search Apple Music"
        />
        {open && suggestions.length > 0 && (
          <ul className="menu absolute z-30 mt-2 max-h-80 w-full overflow-auto">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(s)}
                  className="menu-item py-1.5"
                >
                  <CoverImage
                    url={s.coverUrl}
                    alt=""
                    className="size-11 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink">
                      {s.title}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {s.artist}
                      {s.year ? `, ${s.year}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <p role="status" className="form-foot">
          {searching ? "Searching…" : loadingPick ? "Loading album details…" : "Picking one fills in the cover, details and tracks. Or type them below."}
        </p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        {/* Cover column */}
        <div className="min-w-0">
          <CoverImage sizes={COVER_SIZES.grid} url={cover} alt="cover preview" className="mx-auto aspect-square w-40 md:w-full" />
          <input type="hidden" name="cover_url" value={cover ?? ""} />
          <div className="list-group mt-5 md:mt-3">
            <button type="button" onClick={fetchCover} disabled={!title || !artist || fetching} className="form-action">
              {fetching ? "Searching…" : "Find Cover"}
            </button>
            <label className="form-action">
              Choose Picture
              <input
                type="file"
                name="cover_file"
                accept="image/*"
                onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)}
                className="sr-only"
              />
            </label>
          </div>
          <p role="status" className="form-foot break-words empty:hidden">{fetchMsg ?? (fileName ? `Chosen: ${fileName}` : "")}</p>
        </div>

        {/* Fields column */}
        <div className="min-w-0 space-y-6">
          <div className="list-group">
            <label className="form-row" data-text>
              <span className="form-label">Title</span>
              <input name="title" required placeholder="Required" value={title} onChange={(e) => setTitle(e.target.value)} className="form-value" />
            </label>
            <label className="form-row" data-text>
              <span className="form-label">Artist</span>
              <input name="artist" required placeholder="Required" value={artist} onChange={(e) => setArtist(e.target.value)} className="form-value" />
            </label>
            <label className="form-row" data-text>
              <span className="form-label">Year</span>
              <input name="release_year" inputMode="numeric" placeholder="2026" value={year} onChange={(e) => setYear(e.target.value)} className="form-value" />
            </label>
            <label className="form-row" data-text>
              <span className="form-label">Genre</span>
              <input name="genre" placeholder="K-Pop" value={genre} onChange={(e) => setGenre(e.target.value)} className="form-value" />
            </label>
          </div>

          <div>
            <h2 className="section-title mb-2.5 px-1">Tracks</h2>
            <ol className="list-group" style={{ "--row-inset": "3rem" } as React.CSSProperties}>
              {tracks.map((t, i) => (
                <li key={i} className="form-row flex-nowrap py-0 pr-1" data-text>
                  <span aria-hidden="true" className="w-5 shrink-0 text-sm text-muted tabular-nums">{i + 1}</span>
                  <input type="hidden" name="track_length" value={lengths[i] ?? ""} />
                  <input
                    name="track"
                    value={t}
                    onChange={(e) => setTrack(i, e.target.value)}
                    placeholder={`Track ${i + 1}`}
                    aria-label={`Track ${i + 1}`}
                    className="form-value text-base dense:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => removeTrack(i)}
                    disabled={tracks.length <= 1}
                    aria-label={`Remove track ${i + 1}`}
                    className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-ivory disabled:opacity-30"
                  >
                    <IconX size={18} />
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={addTrack} className="form-action">
                  <IconPlus size={20} />
                  Add Track
                </button>
              </li>
            </ol>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" className="btn btn-primary btn-lg max-sm:w-full">
          Create Album
        </button>
      </div>
    </ActionForm>
  );
}
