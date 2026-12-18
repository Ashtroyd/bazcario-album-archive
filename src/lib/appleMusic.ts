/**
 * Apple Music (iTunes Search API) for artists, their releases and single
 * songs. Public and keyless, so it has none of Spotify's Development Mode
 * limits. Parsers are pure and tested; fetchers are thin wrappers.
 */
import { cleanTitle, hiRes } from "./albumProvider";

const ITUNES = "https://itunes.apple.com";

export type AppleArtist = { id: string; name: string; genre: string | null; url: string | null };

export type AppleRelease = {
  id: string;
  artistId: string;
  artistName: string;
  title: string;
  type: "album" | "single" | "ep";
  releaseDate: string | null;
  coverUrl: string | null;
};

export type AppleSong = {
  id: string;
  title: string;
  artist: string;
  albumTitle: string | null;
  releaseDate: string | null;
  coverUrl: string | null;
  appleUrl: string | null;
  durationMs: number | null;
};

export type ArtistMatch = {
  status: "matched" | "unsure" | "not_found";
  /** The match, or the likeliest few to choose from. */
  candidates: AppleArtist[];
};

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = { results?: any[] } | null | undefined;

const digits = (v: unknown) => (v != null && /^[0-9]{1,20}$/.test(String(v)) ? String(v) : null);

/** Only links into Apple Music are kept. */
function appleUrl(v: unknown): string | null {
  const s = typeof v === "string" ? v.split("?uo=")[0] : "";
  return s.startsWith("https://music.apple.com/") ? s : null;
}

export function normName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^the\s+/, "");
}

export function parseArtists(json: Json): AppleArtist[] {
  return (json?.results ?? [])
    .filter((r) => r?.wrapperType === "artist")
    .map((r) => ({
      id: digits(r.artistId),
      name: typeof r.artistName === "string" ? r.artistName : "",
      genre: typeof r.primaryGenreName === "string" ? r.primaryGenreName : null,
      url: appleUrl(r.artistLinkUrl),
    }))
    .filter((a): a is AppleArtist => !!a.id && !!a.name);
}

/**
 * One exact name match is a match; several, or only near matches, need the
 * owner to choose; nothing at all stays on Spotify.
 */
export function matchArtist(name: string, results: AppleArtist[]): ArtistMatch {
  if (results.length === 0) return { status: "not_found", candidates: [] };
  const target = normName(name);
  const exact = results.filter((r) => normName(r.name) === target);
  if (exact.length === 1) return { status: "matched", candidates: exact };
  if (exact.length > 1) return { status: "unsure", candidates: exact.slice(0, 4) };
  return { status: "unsure", candidates: results.slice(0, 3) };
}

function releaseType(name: string): AppleRelease["type"] {
  if (/\s[-–—]\s*single$/i.test(name)) return "single";
  if (/\s[-–—]\s*ep$/i.test(name)) return "ep";
  return "album";
}

export function parseReleases(json: Json): AppleRelease[] {
  return (json?.results ?? [])
    .filter((r) => r?.wrapperType === "collection")
    .map((r) => {
      const raw = typeof r.collectionName === "string" ? r.collectionName : "";
      return {
        id: digits(r.collectionId),
        artistId: digits(r.artistId),
        artistName: typeof r.artistName === "string" ? r.artistName : "",
        title: cleanTitle(raw),
        type: releaseType(raw),
        releaseDate: typeof r.releaseDate === "string" ? r.releaseDate.slice(0, 10) : null,
        coverUrl: hiRes(r.artworkUrl100),
      };
    })
    .filter((r): r is AppleRelease => !!r.id && !!r.artistId && !!r.title);
}

export function parseSong(r: any): AppleSong | null {
  if (r?.wrapperType !== "track" || r.kind !== "song") return null;
  const id = digits(r.trackId);
  if (!id || typeof r.trackName !== "string" || typeof r.artistName !== "string") return null;
  return {
    id,
    title: r.trackName,
    artist: r.artistName,
    albumTitle: typeof r.collectionName === "string" ? cleanTitle(r.collectionName) : null,
    releaseDate: typeof r.releaseDate === "string" ? r.releaseDate.slice(0, 10) : null,
    coverUrl: hiRes(r.artworkUrl100),
    appleUrl: appleUrl(r.trackViewUrl),
    durationMs: Number.isFinite(r.trackTimeMillis) ? Math.round(r.trackTimeMillis) : null,
  };
}

/** True when two songs share artist and title, ignoring case, punctuation and edition suffixes. */
export function sameSong(a: { title: string; artist: string }, b: { title: string; artist: string }): boolean {
  return releaseKey(a.artist, a.title) === releaseKey(b.artist, b.title);
}

/** Same artist and title, ignoring case, punctuation and edition suffixes. */
export function releaseKey(artist: string, title: string): string {
  return `${normName(artist)}|${normName(cleanTitle(title))}`;
}

async function get(path: string, revalidate: number): Promise<Json> {
  const res = await fetch(`${ITUNES}${path}`, { next: { revalidate } });
  if (!res.ok) throw new Error(`Apple Music request failed (${res.status})`);
  return res.json();
}

export async function searchAppleArtists(term: string, limit = 6): Promise<AppleArtist[]> {
  const q = term.trim();
  if (q.length < 2) return [];
  return parseArtists(
    await get(`/search?term=${encodeURIComponent(q)}&entity=musicArtist&media=music&limit=${limit}`, 86400),
  );
}

export async function getAppleArtistReleases(artistId: string): Promise<AppleRelease[]> {
  if (!digits(artistId)) return [];
  return parseReleases(
    await get(`/lookup?id=${artistId}&entity=album&sort=recent&limit=50`, 0),
  );
}

export async function searchAppleSongs(term: string): Promise<AppleSong[]> {
  const q = term.trim();
  if (q.length < 2) return [];
  const json = await get(`/search?term=${encodeURIComponent(q)}&entity=song&media=music&limit=10`, 3600);
  return (json?.results ?? []).map(parseSong).filter((s): s is AppleSong => s !== null);
}

export async function getAppleSong(trackId: string): Promise<AppleSong | null> {
  if (!digits(trackId)) return null;
  const json = await get(`/lookup?id=${trackId}`, 3600);
  return parseSong(json?.results?.[0]);
}
