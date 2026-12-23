"use client";

import { useRef, useState, useTransition } from "react";
import { createAlbum, lookupCover } from "@/app/actions/albums";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { IconPlus, IconSearch, IconX } from "@/components/icons";

type Suggestion = {
  id: number;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  coverUrl: string | null;
};

const fileInputCls =
  "block min-h-11 w-full min-w-0 text-xs text-muted file:mr-2 file:min-h-11 file:cursor-pointer file:rounded-full file:border-0 file:bg-ivory file:px-4 file:text-sm file:font-semibold file:text-ink dense:file:min-h-9";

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
      else setFetchMsg("No cover found. Try uploading one.");
    });
  }

  return (
    <form action={createAlbum} className="space-y-5">
      {/* Apple Music search */}
      <div className="relative">
        <label className="label" htmlFor="album-search">
          Search Apple Music
        </label>
        <div className="relative">
          <IconSearch size={20} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted" />
          <input
            id="album-search"
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onFocus={() => suggestions.length > 0 && setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            placeholder="Album or artist"
            autoComplete="off"
            className="input pl-11"
          />
        </div>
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
        <p role="status" className="mt-1.5 px-4 text-xs text-muted">
          {searching ? "Searching…" : loadingPick ? "Loading album details…" : "Picking one fills in the cover, details and tracks. Or type them below."}
        </p>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        {/* Cover column */}
        <div className="grid grid-cols-[7rem_minmax(0,1fr)] content-start gap-4 md:grid-cols-1 md:gap-3">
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
            className="btn btn-outline w-full"
          >
            {fetching ? "Searching…" : "Fetch Cover"}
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
          {fetchMsg && <p className="text-xs text-star-ink" role="status">{fetchMsg}</p>}
          </div>
        </div>

        {/* Fields column */}
        <div className="min-w-0 space-y-6">
          <div className="card grid grid-cols-2 gap-3">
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
                Release Year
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
            <h2 className="section-title mb-2.5 px-1">Tracks</h2>
            <ol className="list-group" style={{ "--row-inset": "3rem" } as React.CSSProperties}>
              {tracks.map((t, i) => (
                <li key={i} className="flex items-center gap-3 pr-1 pl-4">
                  <span aria-hidden="true" className="w-5 shrink-0 text-sm text-muted tabular-nums">{i + 1}</span>
                  <input type="hidden" name="track_length" value={lengths[i] ?? ""} />
                  <input
                    name="track"
                    value={t}
                    onChange={(e) => setTrack(i, e.target.value)}
                    placeholder={`Track ${i + 1}`}
                    aria-label={`Track ${i + 1}`}
                    className="min-h-12 min-w-0 flex-1 rounded-lg bg-transparent text-base text-ink placeholder-muted dense:min-h-11"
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
                <button type="button" onClick={addTrack} className="list-row text-accent-ink">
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
    </form>
  );
}
