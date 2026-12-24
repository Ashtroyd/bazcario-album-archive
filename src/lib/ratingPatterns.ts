import { isVariousArtists } from "./artist-link";
import type { StatsAlbumRow } from "./stats";

/**
 * Patterns in one person's own scores, for the /stats page. Pass finished albums
 * only, and convert database `numeric` values with Number() first.
 */

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Standard deviation (n - 1), so short albums don't look steadier than long ones. */
function standardDeviation(values: number[]): number {
  const usual = mean(values);
  return Math.sqrt(values.reduce((sum, v) => sum + (v - usual) ** 2, 0) / (values.length - 1));
}

/** Whole hundredths, so tiny floating-point differences still tie. */
const hundredths = (n: number) => Math.round(n * 100);

/** Points above (+) or below (-) another score, from the one decimal shown for each, so the sum adds up on screen. */
export function pointsFrom(score: number, usual: number): number {
  return (Math.round(score * 10) - Math.round(usual * 10)) / 10;
}

// ---------- What You Love Most ----------

export const MIN_ALBUMS_PER_GENRE = 3;
export const MIN_ALBUMS_PER_ARTIST = 2;
/** For ordering only, every group is treated as having this many extra albums at the person's usual score. */
const EXTRA_USUAL_ALBUMS = 4;

export type LovedGroup = {
  label: string;
  albums: number;
  /** Plain average of the album scores. */
  average: number;
  /** Points above or below the person's average album, as shown on screen. */
  fromUsual: number;
};

export type LovedGroups = {
  /** Most loved first. Includes groups below the person's usual. */
  groups: LovedGroup[];
  /** False when fewer than two groups qualify, or they all show the same average: list them, but don't name a favourite. */
  hasFavourite: boolean;
  /** The person's average album, over every album passed in; null with none. */
  usual: number | null;
  minAlbums: number;
  /** Groups left out for having too few albums, and how many albums they hold. */
  smallGroups: number;
  smallGroupAlbums: number;
  /** Albums with no genre (or artist) at all. They still count toward `usual`. */
  unlabelledAlbums: number;
};

/** "Hip-Hop", "hip hop" and "HipHop " are one group. */
function groupKey(label: string): string {
  const plain = label.normalize("NFKC").toLowerCase().trim();
  return plain.replace(/[\s\p{Pd}]+/gu, "") || plain;
}

/** The spelling used most, then A–Z. */
export function commonest(labels: string[]): string {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
}

/**
 * Groups ranked by how far their albums score above the person's average album.
 * One vote per album. Small groups are pulled toward the usual for ordering, so
 * a couple of lucky scores don't easily beat a long run of good ones. Ties go to more albums, then A–Z.
 */
export function lovedGroups(
  rows: StatsAlbumRow[],
  labelOf: (row: StatsAlbumRow) => string | null,
  minAlbums: number,
): LovedGroups {
  const scored = rows.filter((r): r is StatsAlbumRow & { overall: number } => r.overall != null && Number.isFinite(r.overall));
  const usual = scored.length ? mean(scored.map((r) => r.overall)) : null;

  const byKey = new Map<string, { labels: string[]; scores: number[] }>();
  let unlabelledAlbums = 0;
  for (const row of scored) {
    const label = labelOf(row)?.trim().replace(/\s+/g, " ");
    if (!label) {
      unlabelledAlbums++;
      continue;
    }
    const group = byKey.get(groupKey(label)) ?? { labels: [], scores: [] };
    group.labels.push(label);
    group.scores.push(row.overall);
    byKey.set(groupKey(label), group);
  }

  const all = [...byKey.values()];
  const small = all.filter((g) => g.scores.length < minAlbums);
  const groups = all
    .filter((g) => g.scores.length >= minAlbums)
    .map(({ labels, scores }) => {
      const average = mean(scores);
      const pulled = ((average - usual!) * scores.length) / (scores.length + EXTRA_USUAL_ALBUMS);
      return { label: commonest(labels), albums: scores.length, average, fromUsual: pointsFrom(average, usual!), pulled: hundredths(pulled) };
    })
    .sort((a, b) => b.pulled - a.pulled || b.albums - a.albums || a.label.localeCompare(b.label));

  return {
    groups: groups.map(({ label, albums, average, fromUsual }) => ({ label, albums, average, fromUsual })),
    hasFavourite: new Set(groups.map((g) => g.fromUsual)).size > 1,
    usual,
    minAlbums,
    smallGroups: small.length,
    smallGroupAlbums: small.reduce((n, g) => n + g.scores.length, 0),
    unlabelledAlbums,
  };
}

export const lovedGenres = (rows: StatsAlbumRow[]) => lovedGroups(rows, (r) => r.genre, MIN_ALBUMS_PER_GENRE);

/** Compilations credited to "Various Artists" aren't an artist, so they count as unlabelled. */
export const lovedArtists = (rows: StatsAlbumRow[]) =>
  lovedGroups(rows, (r) => (isVariousArtists(r.artist) ? null : r.artist), MIN_ALBUMS_PER_ARTIST);

// ---------- Track scores by album ----------

/** One of the person's track scores on a finished album. */
export type AlbumTrackScore = { albumId: string; trackOrder: number; rating: number };

/** Shorter albums than this are left out of everything below. */
export const MIN_TRACKS = 6;

/** Each album's scores in running order, split into long enough and too short. */
function scoresByAlbum(tracks: AlbumTrackScore[]) {
  const albums = new Map<string, AlbumTrackScore[]>();
  for (const track of tracks) {
    if (!Number.isFinite(track.rating)) continue;
    const list = albums.get(track.albumId);
    if (list) list.push(track);
    else albums.set(track.albumId, [track]);
  }
  const inOrder = [...albums].map(([albumId, list]) => ({
    albumId,
    scores: list.sort((a, b) => a.trackOrder - b.trackOrder).map((t) => t.rating),
  }));
  const long = inOrder.filter((a) => a.scores.length >= MIN_TRACKS);
  return { long, shortAlbums: inOrder.length - long.length };
}

// ---------- Openers and Closers ----------

export const MIN_ALBUMS_FOR_ENDS = 8;
/** A smaller average gap than this, in points, isn't worth mentioning. */
const MIN_GAP = 0.2;
/** Its usual place among the album's tracks must be this many standard errors from the middle (a t-test, about 4% by chance with 8 albums). */
const MIN_CERTAINTY = 2.6;

export type EndPattern = {
  verdict: "higher" | "lower" | "no pattern";
  /** Average score of the opener (or closer), one vote per album. */
  average: number;
  /** Average score of the same albums' other tracks, one vote per album. */
  restAverage: number;
  /** `average` minus `restAverage`, as shown on screen. */
  gap: number;
  /** Albums where it beat, or fell below, the average of the other tracks. The remainder were level. */
  higherOn: number;
  lowerOn: number;
};

export type OpenersAndClosers = {
  /** Both null until there are enough albums. */
  opener: EndPattern | null;
  closer: EndPattern | null;
  /** Finished albums with enough tracks to count. */
  albums: number;
  missingAlbums: number;
  shortAlbums: number;
};

/**
 * Share of the other tracks a score beats, counting ties as half: 0.5 is the
 * middle. Unlike points, one very low skit can't make every opener look good.
 */
const shareBeaten = (score: number, others: number[]) =>
  mean(others.map((other) => (score > other ? 1 : score === other ? 0.5 : 0)));

/** A pattern needs a gap worth mentioning, on most albums, that is too steady to be chance. */
function endPattern(albums: number[][], position: 0 | -1): EndPattern {
  const pairs = albums.map((scores) => {
    const end = scores.at(position)!;
    const others = position === 0 ? scores.slice(1) : scores.slice(0, -1);
    return { end, rest: mean(others), place: shareBeaten(end, others) - 0.5 };
  });
  const gaps = pairs.map((p) => p.end - p.rest);
  const gap = mean(gaps);
  const higherOn = gaps.filter((g) => hundredths(g) > 0).length;
  const lowerOn = gaps.filter((g) => hundredths(g) < 0).length;
  const direction = Math.sign(gap);
  const places = pairs.map((p) => p.place * direction);
  const steady = mean(places) >= (MIN_CERTAINTY * standardDeviation(places)) / Math.sqrt(places.length);
  const onMost = (gap > 0 ? higherOn : lowerOn) > gaps.length / 2;
  const real = Math.abs(gap) >= MIN_GAP && onMost && steady;

  const average = mean(pairs.map((p) => p.end));
  const restAverage = mean(pairs.map((p) => p.rest));
  return {
    verdict: !real ? "no pattern" : gap > 0 ? "higher" : "lower",
    average,
    restAverage,
    gap: pointsFrom(average, restAverage),
    higherOn,
    lowerOn,
  };
}

/** Does the person score first and last tracks differently from the rest of the same album? */
export function openersAndClosers(tracks: AlbumTrackScore[]): OpenersAndClosers {
  const { long, shortAlbums } = scoresByAlbum(tracks);
  const enough = long.length >= MIN_ALBUMS_FOR_ENDS;
  const scores = long.map((a) => a.scores);
  return {
    opener: enough ? endPattern(scores, 0) : null,
    closer: enough ? endPattern(scores, -1) : null,
    albums: long.length,
    missingAlbums: Math.max(0, MIN_ALBUMS_FOR_ENDS - long.length),
    shortAlbums,
  };
}

// ---------- Most Consistent, Most Up and Down ----------

export const MIN_ALBUMS_FOR_SPREAD = 4;
/** Per list, and never more than a third of the albums, so middling ones get no label. */
const MAX_SPREAD_ALBUMS = 3;

export type AlbumSpread = {
  albumId: string;
  title: string;
  artist: string;
  tracks: number;
  /** Standard deviation of the track scores, in points. 0 = every track the same. */
  spread: number;
  lowest: number;
  highest: number;
};

export type SpreadAlbums = {
  /** Steadiest first. Both lists are empty with too few albums, or when every album is equally spread. */
  consistent: AlbumSpread[];
  /** Widest spread first. Never shares an album, or a tied spread, with `consistent`. */
  upAndDown: AlbumSpread[];
  /** Finished albums with enough tracks to count. */
  albums: number;
  missingAlbums: number;
  shortAlbums: number;
};

/** Albums whose track scores vary least and most. Ties go to more tracks, then title A–Z, then album id. */
export function spreadAlbums(rows: StatsAlbumRow[], tracks: AlbumTrackScore[]): SpreadAlbums {
  const details = new Map(rows.map((r) => [r.albumId, r]));
  const { long, shortAlbums } = scoresByAlbum(tracks.filter((t) => details.has(t.albumId)));
  const albums = long.map(({ albumId, scores }): AlbumSpread => {
    const { title, artist } = details.get(albumId)!;
    return {
      albumId,
      title,
      artist,
      tracks: scores.length,
      spread: standardDeviation(scores),
      lowest: Math.min(...scores),
      highest: Math.max(...scores),
    };
  });
  const counts = { albums: albums.length, missingAlbums: Math.max(0, MIN_ALBUMS_FOR_SPREAD - albums.length), shortAlbums };
  if (counts.missingAlbums > 0) return { consistent: [], upAndDown: [], ...counts };

  const size = (a: AlbumSpread) => hundredths(a.spread);
  const tie = (a: AlbumSpread, b: AlbumSpread) =>
    b.tracks - a.tracks || a.title.localeCompare(b.title) || a.albumId.localeCompare(b.albumId);
  const least = Math.min(...albums.map(size));
  const most = Math.max(...albums.map(size));
  const places = Math.min(MAX_SPREAD_ALBUMS, Math.max(1, Math.floor(albums.length / 3)));

  // An album as varied as the most varied one isn't consistent, and the other way round…
  const consistent = albums.filter((a) => size(a) < most).sort((a, b) => size(a) - size(b) || tie(a, b)).slice(0, places);
  const upAndDown = albums.filter((a) => size(a) > least).sort((a, b) => size(b) - size(a) || tie(a, b)).slice(0, places);
  // …and a spread that reached both lists belongs in neither.
  const inBoth = new Set(consistent.map(size).filter((s) => upAndDown.some((a) => size(a) === s)));
  const notInBoth = (a: AlbumSpread) => !inBoth.has(size(a));
  return { consistent: consistent.filter(notInBoth), upAndDown: upAndDown.filter(notInBoth), ...counts };
}
