import { normName } from "./appleMusic";
import { cleanTitle } from "./albumProvider";

/**
 * Decides whether an album on Spotify is one the archive already has. Albums typed in by hand
 * rarely match Spotify letter for letter, but a wrong match would put scores on the wrong
 * track, so every archive track must find its own partner.
 */

// Apple Music writes "(2023 Version)" where Spotify writes "(2023 Ver.)".
const SHORT_FORMS: Record<string, string> = {
  version: "ver",
  versions: "ver",
  part: "pt",
  volume: "vol",
  remastered: "remaster",
  instrumental: "inst",
  featuring: "feat",
  ft: "feat",
};

/** "Its Me" is "It's Me" and "REM" is "R.E.M.". Names made only of symbols are compared as written. */
function key(name: string): string {
  const joined = name.replace(/['’‘`´]/g, "").replace(/(?<!\p{L})(\p{L})\.(?=\p{L}(?!\p{L}))/gu, "$1");
  const words = normName(joined).split(" ").map((word) => (Object.hasOwn(SHORT_FORMS, word) ? SHORT_FORMS[word] : word));
  return words.join(" ") || name.trim().toLowerCase();
}

export type MatchTrack = { name: string; durationMs?: number | null };

const FEATURE = /^(feat|ft|featuring|with)\b/i;
// "(Live)" or "(English Version)" is a different recording, so those words are never dropped.
const RECORDING =
  /\b(ver|version|remix|mix|edit|live|acoustic|instrumental|inst|demo|sped|slowed|speed|unplugged|remaster|remastered|reprise|part|pt|karaoke|acapella|a cappella|cover|extended|orchestral|interlude|intro|outro|stripped|piano|club|radio|dub|session|english|korean|japanese|chinese|mandarin|cantonese|spanish|french|german|italian|portuguese|thai)\b|\d/i;
// "(한국어 버전)": what it says can't be checked, so it counts as a different recording too.
const OTHER_SCRIPT = /(?!\p{Script=Latin})\p{L}/u;

const stripBrackets = (name: string, drop: (inside: string) => boolean) =>
  name.replace(/[([]([^)\]]*)[)\]]/g, (whole, inside: string) => (drop(inside.trim()) ? " " : whole));

function withoutFeature(name: string): string {
  return key(stripBrackets(name, (inside) => FEATURE.test(inside)).replace(/\s(feat|ft)\.?\s.*?(?=\s[-–—]\s|\s*[([]|$)/i, "")) || key(name);
}

function bareName(name: string): string {
  return key(stripBrackets(name, (inside) => FEATURE.test(inside) || !(RECORDING.test(inside) || OTHER_SCRIPT.test(inside)))) || key(name);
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

/** One slip in one longer word. "Part II" and "Part III", or "Side A" and "Side B", are different tracks. */
function looksLikeTypo(a: string, b: string): boolean {
  const x = withoutFeature(a);
  const y = withoutFeature(b);
  if (Math.min(x.length, y.length) < 8) return false;
  if (x.replace(/\D/g, "") !== y.replace(/\D/g, "")) return false;
  const words = x.split(" ");
  const others = y.split(" ");
  if (words.length !== others.length) return false;
  const changed = words.flatMap((word, i) => (word === others[i] ? [] : [[word, others[i]]]));
  return changed.length === 1 && Math.min(changed[0][0].length, changed[0][1].length) >= 5 && typos(changed[0][0], changed[0][1]) === 1;
}

const SAME_LENGTH_MS = 2000;

/** What marks a recording: "ver", "live", "2023". An instrumental is exactly as long as the song. */
const recordingMarks = (name: string) =>
  (key(name).match(new RegExp(RECORDING.source.replace("|\\d", "|\\d+"), "gi")) ?? []).sort().join(" ");

const BRACKETS = /[([]([^)\]]*)[)\]]/g;

/** The same recording under another name, such as a Korean title on one side and an English one on the other. */
function sameLength(a: MatchTrack, b: MatchTrack): boolean {
  if (!a.durationMs || !b.durationMs || Math.abs(a.durationMs - b.durationMs) > SAME_LENGTH_MS) return false;
  const unreadable = [a.name, b.name].some((name) => [...name.matchAll(BRACKETS)].some((m) => OTHER_SCRIPT.test(m[1])));
  return !unreadable && recordingMarks(a.name) === recordingMarks(b.name);
}

/** "Ana & Bea", "Ana feat. Bea" and Spotify's "Ana, Bea" are the same people. */
const people = (artist: string) => key(artist).replace(/(^|\s)(and|x|feat|ft|featuring|with)(?=\s)/g, "").trim();

/** Same title and artist, ignoring case, punctuation and "- The 2nd Album" style endings. */
export function sameAlbumName(
  archive: { title: string; artist: string },
  spotify: { name: string; artists: string[] },
): boolean {
  const artist = people(archive.artist);
  return (
    key(cleanTitle(archive.title)) === key(cleanTitle(spotify.name)) &&
    (artist === people(spotify.artists.join(", ")) || artist === people(spotify.artists[0] ?? ""))
  );
}

/**
 * For each Spotify track, the index of its archive track, or null for a bonus track the
 * archive doesn't have. Returns null when the lists aren't the same album. Both lists must be
 * in running order.
 */
export function matchTracks(archiveTracks: MatchTrack[], spotifyTracks: MatchTrack[]): (number | null)[] | null {
  const archive = archiveTracks.map((track) => track.name);
  const spotify = spotifyTracks.map((track) => track.name);
  if (archive.length === 0 || archive.length > spotify.length) return null;
  // A single isn't the album it came from; one or two bonus tracks still are.
  if (archive.length < spotify.length * 0.8) return null;

  const result: (number | null)[] = spotify.map(() => null);
  const free = new Set(archive.keys());
  const pair = (s: number, a: number) => {
    result[s] = a;
    free.delete(a);
  };

  for (const name of new Set(archive.map(key))) {
    const ours = archive.flatMap((n, a) => (key(n) === name ? [a] : []));
    const theirs = spotify.flatMap((n, s) => (key(n) === name ? [s] : []));
    if (theirs.length === 0) continue;
    // Two tracks called "Interlude" pair in order. With three on one side, nothing says which is which.
    if (ours.length !== theirs.length) return null;
    theirs.forEach((s, i) => pair(s, ours[i]));
  }

  const open = () => spotify.flatMap((_, s) => (result[s] === null ? [s] : []));
  const close = open().map((s) => ({ s, options: [...free].filter((a) => sameApartFromExtras(archive[a], spotify[s])) }));
  for (const { s, options } of close) {
    const wanted = close.filter((other) => other.options.includes(options[0]));
    if (options.length === 1 && wanted.length === 1) pair(s, options[0]);
  }

  for (const s of open()) {
    if (free.has(s) && looksLikeTypo(archive[s], spotify[s])) pair(s, s);
  }

  // Lengths only settle a few leftovers, in lists that otherwise agree track by track.
  if (archive.length === spotify.length && free.size <= archive.length / 2) {
    for (const s of open()) {
      if (free.has(s) && sameLength(archiveTracks[s], spotifyTracks[s])) pair(s, s);
    }
  }

  return free.size === 0 ? result : null;
}
