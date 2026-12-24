import assert from "node:assert/strict";
import test from "node:test";
import { albumAgreement, computeTasteMatch, matchNeeds, matchWords, suggestFromFriend, type SharedTrack } from "./tasteMatch";

/** Rows for one album from [mine, theirs] pairs. */
const album = (albumId: string, pairs: [number, number][], albumTitle = albumId): SharedTrack[] =>
  pairs.map(([mine, theirs]) => ({ albumId, albumTitle, mine, theirs }));

const SCORES = [6, 9, 7, 8, 5, 9.5, 7.5, 6.5, 8.5, 7];
/** `albums` albums of ten tracks, with the friend's score worked out from mine. */
const library = (theirs: (mine: number, i: number) => number, albums = 3) =>
  Array.from({ length: albums }, (_, a) =>
    album(`a${a}`, SCORES.map((mine, i): [number, number] => [mine, theirs(mine, i)])),
  ).flat();
const pct = (rows: SharedTrack[]) => computeTasteMatch(rows).matchPct;
const swap = (rows: SharedTrack[]) => rows.map((r) => ({ ...r, mine: r.theirs, theirs: r.mine }));

test("no overlap gives no match and says what's missing", () => {
  assert.deepEqual(computeTasteMatch([]), {
    matchPct: null, sharedTracks: 0, sharedAlbums: 0, missingTracks: 10, missingAlbums: 2,
  });
});

test("the minimum is ten shared tracks across two albums", () => {
  const five = SCORES.slice(0, 5).map((s): [number, number] => [s, s]);
  const one = album("a", [[9, 9]]);
  assert.deepEqual(computeTasteMatch(one), {
    matchPct: null, sharedTracks: 1, sharedAlbums: 1, missingTracks: 9, missingAlbums: 1,
  });
  const nine = computeTasteMatch([...album("a", five), ...album("b", five.slice(1))]);
  assert.deepEqual([nine.matchPct, nine.missingTracks, nine.missingAlbums], [null, 1, 0]);
  const oneAlbum = computeTasteMatch(library((s) => s, 1));
  assert.deepEqual([oneAlbum.matchPct, oneAlbum.missingTracks, oneAlbum.missingAlbums], [null, 0, 1]);
  assert.deepEqual(computeTasteMatch([...album("a", five), ...album("b", five)]), {
    matchPct: 79, sharedTracks: 10, sharedAlbums: 2, missingTracks: 0, missingAlbums: 0,
  });
});

test("identical scores reach 100 on a decent sample", () => {
  assert.equal(pct(library((s) => s)), 100);
  assert.equal(pct(library((s) => s, 2)), 91);
});

test("a harsh and a generous rater with the same favourites match", () => {
  assert.equal(pct(library((s) => s - 2.5)), 100);
  assert.equal(pct(library((s) => 5 + (s - 5) / 2)), 100);
});

test("opposite tastes are low and unrelated ones sit near 50", () => {
  assert.equal(pct(library((s) => 14.5 - s)), 0);
  // Each score I give is met equally often by a high and a low one.
  const unrelated = ["a", "b", "c", "d"].flatMap((id) =>
    album(id, [[9, 9], [9, 6], [6, 9], [6, 6], [9, 9], [9, 6], [6, 9], [6, 6]]),
  );
  assert.equal(pct(unrelated), 50);
});

test("people who score everything the same never break it", () => {
  assert.equal(pct(library(() => 8)), 50);
  const flat = (mine: number, theirs: number) => library(() => 0).map((r) => ({ ...r, mine, theirs }));
  assert.equal(pct(flat(8, 8)), 100);
  assert.equal(pct(flat(9, 5)), 50);
  assert.equal(pct(flat(8.1, 8.1)), 100);
});

test("one long album doesn't outweigh three short ones", () => {
  const long = [0, 1, 2].flatMap(() => album("long", SCORES.map((s): [number, number] => [s, s])));
  const short = ["x", "y", "z"].flatMap((id) => album(id, SCORES.map((s): [number, number] => [s, 14.5 - s])));
  const match = pct([...long, ...short]);
  assert.ok(match != null && match < 40, `got ${match}`);
});

test("one shared track of an album counts for less than a whole album", () => {
  const base = library((s) => s);
  const stray = pct([...base, ...album("z", [[9, 5]])])!;
  const whole = pct([...base, ...album("z", [[9, 5], [9, 5], [9, 5], [9, 5]])])!;
  assert.ok(stray > whole, `${stray} vs ${whole}`);
});

test("taste match is symmetric, ignores row order and skips missing scores", () => {
  const rows = library((s, i) => s - (i % 3));
  assert.deepEqual(computeTasteMatch(swap(rows)), computeTasteMatch(rows));
  assert.deepEqual(computeTasteMatch([...rows].reverse()), computeTasteMatch(rows));
  assert.deepEqual(computeTasteMatch([...rows, ...album("z", [[NaN, 5]])]), computeTasteMatch(rows));
});

test("albumAgreement averages only shared tracks and needs three of them", () => {
  const { closest, furthest } = albumAgreement([
    ...album("1", [[8, 8], [8, 8.5], [8, 8.1]], "A"),
    ...album("2", [[9, 5], [9, 5], [9, 5]], "B"),
    ...album("3", [[7, 6], [7, 6], [7, 6]], "C"),
    ...album("4", [[10, 1], [10, 1]], "Too few"),
  ]);
  assert.deepEqual(closest, { albumId: "1", title: "A", mine: 8, theirs: 8.2, sharedTracks: 3 });
  assert.deepEqual(furthest, { albumId: "2", title: "B", mine: 9, theirs: 5, sharedTracks: 3 });
});

test("albumAgreement handles none, one and all the same gap", () => {
  const flat = (id: string, mine: number, theirs: number, n = 3, title = id) =>
    album(id, Array.from({ length: n }, (): [number, number] => [mine, theirs]), title);
  assert.deepEqual(albumAgreement([]), { closest: null, furthest: null });
  assert.deepEqual(albumAgreement(flat("a", 8, 7, 2)), { closest: null, furthest: null });
  const one = albumAgreement(flat("a", 8, 7));
  assert.deepEqual([one.closest?.albumId, one.furthest], ["a", null]);
  const level = albumAgreement([...flat("a", 8, 8.2), ...flat("b", 7, 7.2)]);
  assert.deepEqual([level.closest?.albumId, level.furthest], ["a", null]);
});

test("albumAgreement ties go to more shared tracks, then title, then id", () => {
  const flat = (id: string, mine: number, theirs: number, n: number, title: string) =>
    album(id, Array.from({ length: n }, (): [number, number] => [mine, theirs]), title);
  const rows = [
    ...flat("1", 8, 8, 3, "A"), ...flat("2", 7, 7, 4, "Z"),
    ...flat("5", 9, 6, 3, "M"), ...flat("4", 6, 9, 3, "M"), ...flat("3", 9, 6, 3, "N"),
  ];
  for (const order of [rows, [...rows].reverse()]) {
    const { closest, furthest } = albumAgreement(order);
    assert.deepEqual([closest?.albumId, furthest?.albumId], ["2", "4"]);
  }
});

test("suggestFromFriend skips albums you rated and low scores", () => {
  const theirs = [
    { albumId: "1", title: "A", score: 9 },
    { albumId: "2", title: "B", score: 8.5 },
    { albumId: "3", title: "C", score: 7.9 },
    { albumId: "4", title: "D", score: 9.5 },
  ];
  assert.deepEqual(suggestFromFriend(theirs, new Set(["4"])).map((a) => a.albumId), ["1", "2"]);
});

test("matchWords treats 50 as unrelated, not opposite", () => {
  const words = [null, 100, 90, 89, 75, 74, 60, 59, 50, 40, 39, 25, 24, 0].map(matchWords);
  assert.deepEqual(words, [
    null,
    "Near-identical taste", "Near-identical taste",
    "Very similar taste", "Very similar taste",
    "Some common ground", "Some common ground",
    "Hit and miss", "Hit and miss", "Hit and miss",
    "Different ears", "Different ears",
    "Opposite ears", "Opposite ears",
  ]);
});

test("one track you both hate doesn't turn unrelated tastes into a match", () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    albumId: `a${i % 6}`,
    mine: i === 0 ? 1 : 8 + (i % 2 ? 0.6 : -0.6),
    theirs: i === 0 ? 1 : 8 + (i % 4 < 2 ? 0.6 : -0.6),
  }));
  const { matchPct } = computeTasteMatch(rows);
  assert.ok(matchPct! < 65, `got ${matchPct}`);
});

test("matchNeeds says what's missing", () => {
  assert.equal(matchNeeds({ missingTracks: 0, missingAlbums: 0 }), null);
  assert.equal(matchNeeds({ missingTracks: 1, missingAlbums: 0 }), "Score 1 more track in common to see your match.");
  assert.equal(matchNeeds({ missingTracks: 0, missingAlbums: 1 }), "Score another album in common to see your match.");
  assert.equal(matchNeeds({ missingTracks: 3, missingAlbums: 1 }), "Score 3 more tracks in common, across at least 2 albums, to see your match.");
});
