"use client";

import { useRef, useState, useTransition } from "react";
import { createAlbum, lookupCover } from "@/app/actions/albums";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";

type Suggestion = {
  id: number;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  coverUrl: string | null;
};

const fileInputCls =
  "block w-full min-w-0 text-xs text-muted file:mr-2 file:min-h-10 file:cursor-pointer file:border-0 file:bg-ivory file:px-3 file:text-body";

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
    timer.current = setTimeout(async () => {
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
    }, 300);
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
      const url = await lookupCover(title, artist);
      if (url) setCover(url);
      else setFetchMsg("No cover found — try a manual upload.");
    });
  }

  return (
    <form action={createAlbum} className="space-y-6">
      {/* Apple Music search */}
      <div className="relative">
        <label className="label" htmlFor="album-search">
          Search Apple Music
        </label>
        <input
          id="album-search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => suggestions.length > 0 && setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Album or artist"
          autoComplete="off"
          className="input"
        />
        {searching && (
          <span className="absolute top-9 right-3 animate-pulse text-xs text-muted">
            searching…
          </span>
        )}
        {open && suggestions.length > 0 && (
          <ul className="absolute z-30 mt-1 max-h-80 w-full overflow-auto border border-line bg-surface shadow-[0_12px_28px_rgba(38,37,33,0.18)]">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(s)}
                  className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-ivory"
                >
                  <CoverImage
                    url={s.coverUrl}
                    alt=""
                    className="h-10 w-10 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">
                      {s.title}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {s.artist}
                      {s.year ? ` · ${s.year}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {loadingPick && (
          <p className="mt-1 text-xs text-accent">Loading album details…</p>
        )}
        <p className="mt-1 text-xs text-muted">
          Picking one fills in the cover, details and tracks. Or type them below.
        </p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
        {/* Cover column */}
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-4 md:grid-cols-1 md:gap-2">
          <CoverImage
            sizes={COVER_SIZES.grid}
            url={cover}
            alt="cover preview"
            className="aspect-square w-full self-start"
          />
          <div className="min-w-0 space-y-2">
          <input type="hidden" name="cover_url" value={cover ?? ""} />
          <button
            type="button"
            onClick={fetchCover}
            disabled={!title || !artist || fetching}
            className="btn btn-outline min-h-11 w-full"
          >
            {fetching ? "Searching…" : "Fetch cover"}
          </button>
          <div>
            <label className="label" htmlFor="cover-file">Or upload your own</label>
            <input
              type="file"
              id="cover-file"
              name="cover_file"
              accept="image/*"
              className={fileInputCls}
            />
          </div>
          {fetchMsg && <p className="text-xs text-star-ink">{fetchMsg}</p>}
          </div>
        </div>

        {/* Fields column */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <label className="label" htmlFor="title">
                Title *
              </label>
              <input
                id="title"
                name="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="input"
              />
            </div>
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <label className="label" htmlFor="artist">
                Artist *
              </label>
              <input
                id="artist"
                name="artist"
                required
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="release_year">
                Release year
              </label>
              <input
                id="release_year"
                name="release_year"
                inputMode="numeric"
                placeholder="2026"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="input"
              />
            </div>
            <div>
              <label className="label" htmlFor="genre">
                Genre
              </label>
              <input
                id="genre"
                name="genre"
                placeholder="K-Pop"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="input"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="label mb-0">Tracks</span>
              <button
                type="button"
                onClick={addTrack}
                className="min-h-11 text-sm font-medium text-accent hover:underline"
              >
                + Add track
              </button>
            </div>
            <div className="space-y-2">
              {tracks.map((t, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-6 shrink-0 text-right text-xs text-muted tabular-nums">
                    {i + 1}
                  </span>
                  <input type="hidden" name="track_length" value={lengths[i] ?? ""} />
                  <input
                    name="track"
                    value={t}
                    onChange={(e) => setTrack(i, e.target.value)}
                    placeholder={`Track ${i + 1}`}
                    aria-label={`Track ${i + 1}`}
                    className="input"
                  />
                  <button
                    type="button"
                    onClick={() => removeTrack(i)}
                    aria-label="Remove track"
                    className="btn btn-ghost size-11 shrink-0 p-0 text-muted"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex justify-end">
        <button type="submit" className="btn btn-primary min-h-11 max-sm:w-full">
          Create album
        </button>
      </div>
    </form>
  );
}
