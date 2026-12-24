import { normName } from "./appleMusic";
import { cleanTitle } from "./albumProvider";

/**
 * Decides whether an album on Spotify is one the archive already has. Albums typed in by hand
 * rarely match Spotify letter for letter, but a wrong match would put scores on the wrong
 * track, so every archive track must find its own partner.
 */

// Names made only of symbols normalise to nothing, so compare those as written.
const key = (s: string) => normName(s) || s.trim().toLowerCase();

const FEATURE = /^(feat|ft|featuring|with)\b/i;
// "(Live)" or "(English Version)" is a different recording, so those words are never dropped.
const RECORDING =
  /\b(ver|version|remix|mix|edit|live|acoustic|instrumental|inst|demo|sped|slowed|speed|unplugged|remaster|remastered|reprise|part|pt|karaoke|acapella|a cappella|cover|extended|orchestral|interlude|intro|outro)\b|\d/i;

const stripBrackets = (name: string, drop: (inside: string) => boolean) =>
  name.replace(/[([]([^)\]]*)[)\]]/g, (whole, inside: string) => (drop(inside.trim()) ? " " : whole));

function withoutFeature(name: string): string {
  return key(stripBrackets(name, (inside) => FEATURE.test(inside)).replace(/\s(feat|ft)\.?\s.*$/i, "")) || key(name);
}

function bareName(name: string): string {
  return key(stripBrackets(name, (inside) => FEATURE.test(inside) || !RECORDING.test(inside))) || key(name);
}

function sameApartFromExtras(a: string, b: string): boolean {
  if (withoutFeature(a) === withoutFeature(b)) return true;
  // Only one side may carry the extra words: "Pocket (YEJI)" isn't "Pocket (YUNA)".
  const bare = bareName(a);
  return bare === bareName(b) && (withoutFeature(a) === bare || withoutFeature(b) === bare);
}

/** Number of single-letter edits, counting two swapped neighbours as one. */
function typos(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const change = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + change);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

function looksLikeTypo(a: string, b: string): boolean {
  const x = withoutFeature(a);
  const y = withoutFeature(b);
  if (Math.min(x.length, y.length) < 8) return false;
  if (x.replace(/\D/g, "") !== y.replace(/\D/g, "")) return false;
  return typos(x, y) === 1;
}

/** Same title and artist, ignoring case, punctuation and "- The 2nd Album" style endings. */
export function sameAlbumName(
  archive: { title: string; artist: string },
  spotify: { name: string; artists: string[] },
): boolean {
  const artist = key(archive.artist);
  return (
    key(cleanTitle(archive.title)) === key(cleanTitle(spotify.name)) &&
    (artist === key(spotify.artists.join(", ")) || artist === key(spotify.artists[0] ?? ""))
  );
}

/**
 * For each Spotify track, the index of its archive track, or null for a bonus track the
 * archive doesn't have. Returns null when the lists aren't the same album. Both lists must be
 * in running order.
 */
export function matchTracks(archive: string[], spotify: string[]): (number | null)[] | null {
  if (archive.length === 0 || archive.length > spotify.length) return null;
  // A single isn't the album it came from; one or two bonus tracks still are.
  if (archive.length < spotify.length * 0.8) return null;

  const result: (number | null)[] = spotify.map(() => null);
  const free = new Set(archive.keys());
  const pair = (s: number, a: number) => {
    result[s] = a;
    free.delete(a);
  };

  spotify.forEach((name, s) => {
    // The same position first, so two tracks with one name keep their order.
    const same = [...free].filter((a) => key(archive[a]) === key(name));
    if (same.length > 0) pair(s, same.includes(s) ? s : same[0]);
  });

  const open = () => spotify.flatMap((_, s) => (result[s] === null ? [s] : []));
  const close = open().map((s) => ({ s, options: [...free].filter((a) => sameApartFromExtras(archive[a], spotify[s])) }));
  for (const { s, options } of close) {
    const wanted = close.filter((other) => other.options.includes(options[0]));
    if (options.length === 1 && wanted.length === 1) pair(s, options[0]);
  }

  for (const s of open()) {
    if (free.has(s) && looksLikeTypo(archive[s], spotify[s])) pair(s, s);
  }

  return free.size === 0 ? result : null;
}
