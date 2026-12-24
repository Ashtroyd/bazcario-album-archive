import { cleanTitle } from "./albumProvider";
import { listNames, shortNames } from "./albumStory";
import { normName } from "./appleMusic";
import { isFinished, scoredCount, type LibraryAlbum } from "./library";

/** Everything an artist's page works out from its rows. */

/** The same for every spelling of a name. Names made only of symbols ("!!!") are compared as typed. */
export const nameKey = (name: string) => normName(name) || name.normalize("NFC").trim().toLowerCase();

export function sameArtist(name: string): (other: string) => boolean {
  const key = nameKey(name);
  return (other) => key !== "" && nameKey(other) === key;
}

/** `?name=` from the address: missing, empty and repeated values are all possible. */
export function artistParam(value: string | string[] | undefined): string {
  return ((Array.isArray(value) ? value[0] : value) ?? "").trim();
}

/** Newest year first, albums without one last, then by title. */
export function byNewest(a: { year: number | null; title: string }, b: { year: number | null; title: string }): number {
  return (b.year ?? -Infinity) - (a.year ?? -Infinity) || a.title.localeCompare(b.title, "en");
}

export type ArtistSummary = {
  albums: number;
  finished: number;
  tracks: number;
  tracksScored: number;
  /** Your average over finished albums, one vote each. Null with none finished. */
  average: number | null;
};

export function artistSummary(albums: LibraryAlbum[]): ArtistSummary {
  const finished = albums.filter(isFinished);
  const scores = finished.flatMap((a) => a.mine?.score ?? []);
  return {
    albums: albums.length,
    finished: finished.length,
    tracks: albums.reduce((n, a) => n + a.tracks.length, 0),
    tracksScored: albums.reduce((n, a) => n + scoredCount(a), 0),
    average: scores.length ? scores.reduce((sum, s) => sum + s, 0) / scores.length : null,
  };
}

/** "4 albums, 3 finished by you". */
export function albumCountLine({ albums, finished }: Pick<ArtistSummary, "albums" | "finished">): string {
  if (albums === 0) return "No albums here yet";
  return `${albums} album${albums === 1 ? "" : "s"}, ${finished || "none"} finished by you`;
}

export type TopTrack = { id: string; name: string; score: number; albumId: string; album: string; cover: string | null };

const MIN_SCORED = 3;
const MAX_TOP = 5;

/** Your best tracks. Pass albums newest first: ties keep that order, then running order. Empty until 3 are scored. */
export function topTracks(albums: LibraryAlbum[]): TopTrack[] {
  const scored = albums.flatMap((a) =>
    a.tracks.flatMap((t) => (t.score == null ? [] : [{ id: t.id, name: t.name, score: t.score, albumId: a.id, album: a.title, cover: a.cover }])));
  return scored.length < MIN_SCORED ? [] : scored.sort((a, b) => b.score - a.score).slice(0, MAX_TOP);
}

/** "Scored by Maya", "Scored by Maya and Tom" or "Scored by Maya and 3 others". Null for nobody. */
export function scoredBy(names: (string | null)[]): string | null {
  if (names.length === 0) return null;
  const known = names.flatMap((n) => n?.trim() || []).sort((a, b) => a.localeCompare(b, "en"));
  const shown = [...shortNames(known), ...Array<string>(names.length - known.length).fill("a friend")];
  if (shown.length > 2) return `Scored by ${shown[0]} and ${shown.length - 1} others`;
  return known.length === 0 && shown.length === 2 ? "Scored by 2 friends" : `Scored by ${listNames(shown)}`;
}

/** Releases whose title isn't among this artist's albums, each title once. */
export function notInArchive<T extends { title: string }>(releases: T[], titles: string[]): T[] {
  // The artist is already the same, so only titles are compared, as `releaseKey` does.
  // Unlike it, albums called "+" and "=" stay apart.
  const key = (title: string) => nameKey(cleanTitle(title));
  const seen = new Set(titles.map(key));
  return releases.filter((r) => !seen.has(key(r.title)) && seen.add(key(r.title)));
}
