import assert from "node:assert/strict";
import test from "node:test";
import {
  lovedArtists,
  lovedGenres,
  openersAndClosers,
  pointsFrom,
  spreadAlbums,
  type AlbumTrackScore,
} from "./ratingPatterns";
import type { StatsAlbumRow } from "./stats";

let nextId = 0;
const album = (over: Partial<StatsAlbumRow>): StatsAlbumRow => ({
  albumId: `id-${nextId++}`,
  title: "Album",
  artist: "Artist",
  genre: null,
  releaseYear: null,
  overall: null,
  ...over,
});
const genre = (name: string | null, ...scores: number[]) => scores.map((overall) => album({ genre: name, overall }));
const artist = (name: string, ...scores: number[]) => scores.map((overall) => album({ artist: name, overall }));
const labels = (groups: { label: string }[]) => groups.map((g) => g.label);

/** Album id to its scores in running order. */
const tracks = (albums: Record<string, number[]>): AlbumTrackScore[] =>
  Object.entries(albums).flatMap(([albumId, scores]) => scores.map((rating, i) => ({ albumId, trackOrder: i + 1, rating })));
const repeat = (count: number, scores: number[]) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`a${i}`, scores]));
const rowsFor = (albums: Record<string, number[]>) => Object.keys(albums).map((albumId) => album({ albumId, title: albumId }));
const spreads = (albums: Record<string, number[]>) => spreadAlbums(rowsFor(albums), tracks(albums));
const ids = (list: { albumId: string }[]) => list.map((a) => a.albumId);

test("pointsFrom matches the scores shown", () => {
  assert.equal(pointsFrom(8.44, 7.86), 0.5); // 8.4 against 7.9
  assert.equal(pointsFrom(7, 7.5), -0.5);
});

test("genres rank by liking, not by album count", () => {
  const loved = lovedGenres([...genre("Rock", 7, 7, 7, 7, 7, 7), ...genre("Soul", 9, 9, 9)]);
  assert.deepEqual(labels(loved.groups), ["Soul", "Rock"]);
  assert.equal(loved.groups[0].fromUsual, 1.3); // 9.0 against 7.7
  assert.equal(loved.hasFavourite, true);
});

test("a generous and a harsh rater with the same favourites get the same answer", () => {
  const rows = (shift: number) => [...genre("Soul", 9, 9, 9), ...genre("Rock", 8, 8, 8), ...genre("Pop", 7, 7, 7)].map((r) => ({ ...r, overall: r.overall! + shift }));
  const generous = lovedGenres(rows(0)).groups;
  const harsh = lovedGenres(rows(-4)).groups;
  assert.deepEqual(harsh.map((g) => [g.label, g.fromUsual]), generous.map((g) => [g.label, g.fromUsual]));
});

test("a lucky 10 or two don't beat eight 9s", () => {
  const rest = genre("Pop", 6, 6, 6, 6, 7, 7);
  const one = lovedGenres([...genre("Jazz", 10), ...genre("Soul", 9, 9, 9, 9, 9, 9, 9, 9), ...rest]);
  assert.deepEqual(labels(one.groups), ["Soul", "Pop"]);
  assert.deepEqual([one.smallGroups, one.smallGroupAlbums], [1, 1]);

  const two = lovedArtists([...artist("Lucky", 10, 10), ...artist("Steady", 9, 9, 9, 9, 9, 9, 9, 9), ...artist("Other", ...Array(20).fill(7))]);
  assert.deepEqual(labels(two.groups), ["Steady", "Lucky", "Other"]);
});

test("spellings merge under the most used one, and missing genres are counted", () => {
  const loved = lovedGenres([
    ...genre("Hip-Hop", 8, 8),
    ...genre(" hip hop ", 8),
    ...genre("HipHop", 8),
    ...genre(null, 6),
    ...genre("  ", 6),
  ]);
  assert.deepEqual(loved.groups.map((g) => [g.label, g.albums]), [["Hip-Hop", 4]]);
  assert.equal(loved.unlabelledAlbums, 2);
  assert.equal(loved.hasFavourite, false); // nothing to compare it with
});

test("Various Artists is not an artist", () => {
  const loved = lovedArtists([...artist("Various Artists", 9, 9), ...artist("X", 7, 7)]);
  assert.deepEqual(labels(loved.groups), ["X"]);
  assert.equal(loved.unlabelledAlbums, 2);
});

test("identical scores have no favourite; ties go to more albums, then A–Z", () => {
  const loved = lovedGenres([...genre("Soul", 8, 8, 8), ...genre("Folk", 8, 8, 8), ...genre("Rock", 8, 8, 8, 8)]);
  assert.deepEqual(labels(loved.groups), ["Rock", "Folk", "Soul"]);
  assert.equal(loved.hasFavourite, false);
});

test("no albums, or none with a score, gives empty results", () => {
  for (const rows of [[], [album({ genre: "Soul" })]]) {
    const loved = lovedGenres(rows);
    assert.deepEqual([loved.groups, loved.usual, loved.hasFavourite], [[], null, false]);
  }
});

test("openers need 8 albums of 6 tracks", () => {
  const few = openersAndClosers(tracks({ ...repeat(7, [9, 7, 7, 7, 7, 7]), short: [9, 7, 7, 7, 7] }));
  assert.deepEqual(few, { opener: null, closer: null, albums: 7, missingAlbums: 1, shortAlbums: 1 });
  assert.equal(openersAndClosers(tracks(repeat(8, [9, 7, 7, 7, 7, 7]))).opener?.verdict, "higher");
});

test("openers and closers are compared with the same album's other tracks", () => {
  const { opener, closer } = openersAndClosers(tracks(repeat(8, [9, 7, 7, 7, 7, 5])));
  assert.deepEqual([opener?.verdict, opener?.average, opener?.gap], ["higher", 9, 2.4]);
  assert.deepEqual([opener?.higherOn, opener?.lowerOn], [8, 0]);
  assert.equal(closer?.verdict, "lower");
  assert.equal(closer?.lowerOn, 8);
});

test("running order comes from track order, with gaps and shuffled rows", () => {
  const rows = tracks(repeat(8, [9, 7, 7, 7, 7, 5])).map((t) => ({ ...t, trackOrder: t.trackOrder * 3 }));
  assert.deepEqual(openersAndClosers([...rows].reverse()), openersAndClosers(rows));
});

test("small, one-off or absent gaps are no pattern", () => {
  const verdict = (albums: Record<string, number[]>) => openersAndClosers(tracks(albums)).opener?.verdict;
  assert.equal(verdict(repeat(20, [8, 8, 8, 8, 8, 8])), "no pattern");
  assert.equal(verdict(repeat(20, [8.1, 8, 8, 8, 8, 8])), "no pattern");
  assert.equal(verdict({ ...repeat(9, [7, 7, 7, 7, 7, 7]), loved: [10, 5, 5, 5, 5, 5] }), "no pattern");
  const split = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`s${i}`, [i % 2 ? 9 : 6, 7, 7, 7, 7, 7]]));
  assert.equal(verdict(split), "no pattern");
});

test("random scores rarely claim a pattern, even with the odd hated skit", () => {
  let seed = 1;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let claims = 0;
  const runs = 1000;
  for (let i = 0; i < runs; i++) {
    const albums = Object.fromEntries(
      Array.from({ length: 10 }, (_, a) => [`a${a}`, Array.from({ length: 10 }, () => (random() < 0.08 ? 2 : 7 + Math.round(random() * 4) / 2))]),
    );
    const { opener, closer } = openersAndClosers(tracks(albums));
    if (opener?.verdict !== "no pattern" || closer?.verdict !== "no pattern") claims++;
  }
  assert.ok(claims / runs < 0.1, `${claims} of ${runs}`);
});

test("spread lists need 4 albums and never share one", () => {
  const four = { flat: [8, 8, 8, 8, 8, 8], calm: [8, 8, 8, 8, 8, 9], lively: [6, 7, 8, 9, 8, 7], wild: [2, 10, 3, 9, 4, 10] };
  const result = spreads(four);
  assert.deepEqual([ids(result.consistent), ids(result.upAndDown)], [["flat"], ["wild"]]);
  assert.equal(result.consistent[0].spread, 0);
  assert.deepEqual([result.upAndDown[0].lowest, result.upAndDown[0].highest], [2, 10]);

  const three = spreads({ flat: four.flat, calm: four.calm, wild: four.wild, short: [1, 10] });
  assert.deepEqual(three, { consistent: [], upAndDown: [], albums: 3, missingAlbums: 1, shortAlbums: 1 });
});

test("spread ties are stable and equal albums aren't split between the lists", () => {
  const flat = [8, 8, 8, 8, 8, 8];
  const bumpy = [7, 9, 7, 9, 7, 9];
  assert.deepEqual(spreads({ a: flat, b: flat, c: flat, d: flat }).consistent, []);

  const oneBumpy = { b: flat, a: flat, long: [...flat, 8], c: flat, d: flat, x: bumpy };
  const result = spreads(oneBumpy);
  assert.deepEqual([ids(result.consistent), ids(result.upAndDown)], [["long", "a"], ["x"]]);
  assert.deepEqual(spreadAlbums(rowsFor(oneBumpy).reverse(), tracks(oneBumpy).reverse()), result);

  const middle = spreads({ a: flat, b: bumpy, c: bumpy, d: [2, 9, 2, 9, 2, 9] });
  assert.deepEqual([ids(middle.consistent), ids(middle.upAndDown)], [["a"], ["d"]]);
});
