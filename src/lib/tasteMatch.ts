import { averageScore } from "./scoreTier";

/**
 * One track that BOTH people have scored. Never pass anything else: a friend's
 * other scores are hidden, so no number here may depend on them. Convert
 * database `numeric` values with Number() first.
 */
export type SharedTrack = {
  albumId: string;
  albumTitle: string;
  mine: number;
  theirs: number;
};

export type TasteMatch = {
  /** 0–100 (about 50 = unrelated tastes), or null when there isn't enough overlap. */
  matchPct: number | null;
  sharedTracks: number;
  sharedAlbums: number;
  /** How many more shared tracks and albums are needed; both 0 once there's a match. */
  missingTracks: number;
  missingAlbums: number;
};

export const MIN_SHARED_TRACKS = 10;
export const MIN_SHARED_ALBUMS = 2;
/** An album counts in full from this many shared tracks, and in part below it. */
const FULL_ALBUM_TRACKS = 4;
/** Shared tracks needed before a match is no longer pulled toward 50… */
const FULL_SAMPLE_TRACKS = 30;
/** …with no single album supplying more than this many of them. */
const MAX_SAMPLE_PER_ALBUM = 10;
/** Below this spread (standard deviation, in points) someone barely has favourites. */
const MIN_SPREAD = 0.5;
/** One loved or hated track counts for at most this many of a person's own spreads. */
const MAX_SPREADS = 2;
/** Typical gap, in points, at which near-flat scores stop counting as agreement. */
const FLAT_GAP = 1;

function groupByAlbum<T extends Pick<SharedTrack, "albumId" | "mine" | "theirs">>(shared: T[]): Map<string, T[]> {
  const albums = new Map<string, T[]>();
  for (const row of shared) {
    if (!Number.isFinite(row.mine) || !Number.isFinite(row.theirs)) continue;
    const rows = albums.get(row.albumId);
    if (rows) rows.push(row);
    else albums.set(row.albumId, [row]);
  }
  return albums;
}

/**
 * Do two people like the same things? Each score is compared with that person's
 * own usual level on the shared tracks, so harsh and generous raters with the
 * same favourites match. 100 = the same highs and lows, 50 = unrelated,
 * 0 = opposite. Albums count evenly, small samples are pulled toward 50, and one
 * extreme score is reined in so that a skit you both hate can't make a match.
 *
 * It is a weighted correlation. When someone scores nearly everything the same
 * there are no favourites to compare, so closeness of the actual scores fills in.
 */
export function computeTasteMatch(shared: Pick<SharedTrack, "albumId" | "mine" | "theirs">[]): TasteMatch {
  const albums = [...groupByAlbum(shared).values()];
  const sharedTracks = albums.reduce((n, rows) => n + rows.length, 0);
  const counts = {
    sharedTracks,
    sharedAlbums: albums.length,
    missingTracks: Math.max(0, MIN_SHARED_TRACKS - sharedTracks),
    missingAlbums: Math.max(0, MIN_SHARED_ALBUMS - albums.length),
  };
  if (counts.missingTracks > 0 || counts.missingAlbums > 0) return { matchPct: null, ...counts };

  const rows = albums.flatMap((album) =>
    album.map((r) => ({ ...r, weight: Math.min(1, album.length / FULL_ALBUM_TRACKS) / album.length })),
  );
  const totalWeight = rows.reduce((sum, r) => sum + r.weight, 0);
  const mean = (value: (r: (typeof rows)[number]) => number) =>
    rows.reduce((sum, r) => sum + r.weight * value(r), 0) / totalWeight;

  const reinIn = (value: (r: (typeof rows)[number]) => number) => {
    const usual = mean(value);
    const reach = MAX_SPREADS * Math.sqrt(mean((r) => (value(r) - usual) ** 2));
    return (r: (typeof rows)[number]) => Math.min(usual + reach, Math.max(usual - reach, value(r)));
  };
  const mine = reinIn((r) => r.mine);
  const theirs = reinIn((r) => r.theirs);
  const myUsual = mean(mine);
  const theirUsual = mean(theirs);
  const mySpread = Math.sqrt(mean((r) => (mine(r) - myUsual) ** 2));
  const theirSpread = Math.sqrt(mean((r) => (theirs(r) - theirUsual) ** 2));
  const together = mean((r) => (mine(r) - myUsual) * (theirs(r) - theirUsual));

  // With enough spread this is the plain correlation; with less, it fades to 0…
  const favourites = together / (Math.max(mySpread, MIN_SPREAD) * Math.max(theirSpread, MIN_SPREAD));
  // …and closeness of the actual scores takes up the slack.
  const flatness = 1 - Math.min(1, mySpread / MIN_SPREAD) * Math.min(1, theirSpread / MIN_SPREAD);
  const closeness = Math.max(0, 1 - mean((r) => Math.abs(r.mine - r.theirs)) / FLAT_GAP);

  const sample = albums.reduce((n, album) => n + Math.min(album.length, MAX_SAMPLE_PER_ALBUM), 0);
  const confidence = Math.sqrt(Math.min(1, sample / FULL_SAMPLE_TRACKS));

  const pct = Math.round(50 + 50 * confidence * (favourites + flatness * closeness));
  return { matchPct: Math.min(100, Math.max(0, pct)), ...counts };
}

/** A plain-words summary of a taste-match percentage, where 50 means unrelated tastes. */
export function matchWords(pct: number | null): string | null {
  if (pct == null) return null;
  if (pct >= 90) return "Near-identical taste";
  if (pct >= 75) return "Very similar taste";
  if (pct >= 60) return "Some common ground";
  if (pct >= 40) return "Hit and miss";
  if (pct >= 25) return "Different ears";
  return "Opposite ears";
}

/** What two people still need to score before there's a match, or null when there is one. */
export function matchNeeds({ missingTracks, missingAlbums }: Pick<TasteMatch, "missingTracks" | "missingAlbums">): string | null {
  if (missingTracks === 0 && missingAlbums === 0) return null;
  const tracks = `${missingTracks} more ${missingTracks === 1 ? "track" : "tracks"}`;
  if (missingAlbums === 0) return `Score ${tracks} in common to see your match.`;
  if (missingTracks === 0) return "Score another album in common to see your match.";
  return `Score ${tracks} in common, across at least ${MIN_SHARED_ALBUMS} albums, to see your match.`;
}

export type SharedAlbum = {
  albumId: string;
  title: string;
  /** Each person's average over the shared tracks only, to two decimals. */
  mine: number;
  theirs: number;
  sharedTracks: number;
};

/** Fewer shared tracks than this and an album can't be "Agree Most" or "Split Most". */
export const MIN_TRACKS_PER_ALBUM = 3;

/**
 * The shared albums whose averages are closest together and furthest apart, in
 * actual points, using only tracks both people scored. Ties go to the album with
 * more shared tracks, then title A–Z, then album id. `furthest` is null unless
 * its gap is bigger than the closest one's.
 */
export function albumAgreement(shared: SharedTrack[]): { closest: SharedAlbum | null; furthest: SharedAlbum | null } {
  const albums: SharedAlbum[] = [];
  for (const [albumId, rows] of groupByAlbum(shared)) {
    if (rows.length < MIN_TRACKS_PER_ALBUM) continue;
    const mine = averageScore(rows.map((r) => r.mine));
    const theirs = averageScore(rows.map((r) => r.theirs));
    if (mine == null || theirs == null) continue;
    albums.push({ albumId, title: rows[0].albumTitle, mine, theirs, sharedTracks: rows.length });
  }
  // Whole hundredths, so 8.2 - 8 and 7.2 - 7 really tie.
  const gap = (a: SharedAlbum) => Math.round(Math.abs(a.mine - a.theirs) * 100);
  const tie = (a: SharedAlbum, b: SharedAlbum) =>
    b.sharedTracks - a.sharedTracks || a.title.localeCompare(b.title) || a.albumId.localeCompare(b.albumId);

  const closest = [...albums].sort((a, b) => gap(a) - gap(b) || tie(a, b))[0] ?? null;
  const furthest = [...albums].sort((a, b) => gap(b) - gap(a) || tie(a, b))[0] ?? null;
  if (!closest || !furthest || gap(furthest) === gap(closest)) return { closest, furthest: null };
  return { closest, furthest };
}

/** A friend's highest-scored albums that you haven't rated yet. */
export function suggestFromFriend<T extends { albumId: string; score: number; title: string }>(
  theirs: T[],
  myRatedAlbumIds: Set<string>,
  minScore = 8,
  limit = 4,
): T[] {
  return theirs
    .filter((a) => a.score >= minScore && !myRatedAlbumIds.has(a.albumId))
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}
