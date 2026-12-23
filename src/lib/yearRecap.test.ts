import assert from "node:assert/strict";
import test from "node:test";
import {
  albumBars,
  biggestDisagreement,
  dailyCounts,
  heatmapRange,
  heatmapWeeks,
  kindestHarshest,
  monthlyCounts,
  parseRecapScope,
  ratingAge,
  scoredAlbums,
  streaks,
  topGenre,
  type YearRatingRow,
} from "./yearRecap";

const now = new Date("2026-12-18T12:00:00Z");
const row = (id: string, score: number | null, at: string, year: number | null, genre: string | null = null): YearRatingRow => ({
  album_id: id,
  overall_rating: score,
  updated_at: at,
  album: { id, title: `T${id}`, artist: "A", cover_image_url: null, release_year: year, genre },
});

test("parseRecapScope accepts a past year or all", () => {
  assert.deepEqual(parseRecapScope("2025", now), { kind: "year", year: 2025 });
  assert.deepEqual(parseRecapScope("all", now), { kind: "all" });
  assert.deepEqual(parseRecapScope("2030", now), { kind: "year", year: 2026 });
  assert.deepEqual(parseRecapScope("abc", now), { kind: "year", year: 2026 });
});

test("scoredAlbums keeps scored albums in the year, best first", () => {
  const rows = [row("1", 7, "2026-03-01T00:00:00Z", 2020), row("2", 9, "2026-04-01T00:00:00Z", 2010), row("3", null, "2026-04-01T00:00:00Z", 2000), row("4", 10, "2025-12-31T23:00:00Z", 1990)];
  assert.deepEqual(scoredAlbums(rows, { kind: "year", year: 2026 }).map((a) => a.album_id), ["2", "1"]);
  assert.deepEqual(scoredAlbums(rows, { kind: "all" }).map((a) => a.album_id), ["4", "2", "1"]);
});

test("ratingAge weights release years by score", () => {
  const albums = scoredAlbums([row("1", 9, "2026-01-01T00:00:00Z", 2000), row("2", 3, "2026-01-01T00:00:00Z", 2020), row("3", 8, "2026-01-01T00:00:00Z", null)], { kind: "all" });
  assert.equal(ratingAge(albums), 2005);
  assert.equal(ratingAge([]), null);
});

test("kindestHarshest needs two months of 2+ albums", () => {
  const albums = scoredAlbums(
    [row("1", 9, "2026-01-02T00:00:00Z", null), row("2", 8, "2026-01-05T00:00:00Z", null), row("3", 5, "2026-02-01T00:00:00Z", null), row("4", 6, "2026-02-03T00:00:00Z", null), row("5", 1, "2026-03-01T00:00:00Z", null)],
    { kind: "all" },
  );
  const { kindest, harshest } = kindestHarshest(albums);
  assert.deepEqual(kindest, { month: "2026-01", count: 2, average: 8.5 });
  assert.deepEqual(harshest, { month: "2026-02", count: 2, average: 5.5 });
  assert.deepEqual(kindestHarshest(albums.slice(0, 2)), { kindest: null, harshest: null });
});

test("topGenre groups case-insensitively", () => {
  const albums = scoredAlbums([row("1", 9, "2026-01-01T00:00:00Z", null, "K-pop"), row("2", 6, "2026-01-01T00:00:00Z", null, "k-pop "), row("3", 10, "2026-01-01T00:00:00Z", null, "Rock")], { kind: "all" });
  assert.deepEqual(topGenre(albums), { genre: "K-pop", count: 2 });
});

test("topGenre needs at least two albums in a genre", () => {
  const albums = scoredAlbums([row("1", 9, "2026-01-01T00:00:00Z", null, "Disco"), row("2", 6, "2026-01-01T00:00:00Z", null, "Folk")], { kind: "all" });
  assert.equal(topGenre(albums), null);
});

test("monthlyCounts keeps quiet months, crosses new year and ignores days outside the range", () => {
  const counts = dailyCounts(["2025-12-19", "2025-12-20", "2026-02-01", "2026-02-28"]);
  assert.deepEqual(monthlyCounts(counts, "2025-12-20", "2026-03-05"), [
    { month: "2025-12", count: 1 }, { month: "2026-01", count: 0 }, { month: "2026-02", count: 2 }, { month: "2026-03", count: 0 },
  ]);
  assert.equal(monthlyCounts(new Map(), "2026-01-01", "2026-12-31").length, 12);
});

test("heatmap grid starts on Monday and buckets by the busiest day", () => {
  const counts = dailyCounts(["2026-01-01T10:00:00Z", "2026-01-01T11:00:00Z", "2026-01-02", "2026-01-02", "2026-01-02", "2026-01-02", "2025-12-31"]);
  const weeks = heatmapWeeks(counts, "2026-01-01", "2026-01-11");
  assert.equal(weeks.length, 2);
  assert.equal(weeks[0][0], null); // Mon 29 Dec
  assert.equal(weeks[0][2], null); // Wed 31 Dec is outside the range
  assert.deepEqual(weeks[0][3], { date: "2026-01-01", count: 2, level: 2 });
  assert.deepEqual(weeks[0][4], { date: "2026-01-02", count: 4, level: 4 });
  assert.deepEqual(weeks[1][6], { date: "2026-01-11", count: 0, level: 0 });
  assert.deepEqual(heatmapRange({ kind: "year", year: 2025 }, now), { start: "2025-01-01", end: "2025-12-31" });
  assert.deepEqual(heatmapRange({ kind: "all" }, now), { start: "2025-12-20", end: "2026-12-18" });
});

test("streaks counts active days and the longest run", () => {
  assert.deepEqual(streaks(dailyCounts(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-07", "2026-01-08"])), { activeDays: 5, longest: 3 });
  assert.deepEqual(streaks(new Map()), { activeDays: 0, longest: 0 });
});

test("biggestDisagreement finds the widest gap with a friend", () => {
  const albums = scoredAlbums([row("1", 9, "2026-01-01T00:00:00Z", null), row("2", 5, "2026-01-01T00:00:00Z", null)], { kind: "all" });
  const people = [{ id: "f", name: "Fi" }];
  const result = biggestDisagreement(albums, [{ user_id: "f", album_id: "1", overall_rating: 8 }, { user_id: "f", album_id: "2", overall_rating: 9.5 }, { user_id: "x", album_id: "1", overall_rating: 0 }], people);
  assert.equal(result?.album.album_id, "2");
  assert.equal(result?.gap, 4.5);
});

test("albumBars keeps running order, averages only friends and hides them on tracks you haven't scored", () => {
  const rows = [
    { id: "t1", album_id: "a", name: "One", scores: [{ user_id: "me", rating: "8.50" }, { user_id: "f1", rating: 6 }, { user_id: "f2", rating: 8 }, { user_id: "stranger", rating: 1 }] },
    { id: "t2", album_id: "a", name: "Two", scores: [{ user_id: "f1", rating: 9 }] },
    { id: "t3", album_id: "b", name: "Three", scores: null },
  ];
  const bars = albumBars(rows, "me", ["f1", "f2"], new Map([["a", { hue: 210, strength: 0.5 }]]));
  assert.deepEqual(bars.get("a"), {
    id: "a", hue: 210, tint: 0.5,
    tracks: [{ id: "t1", name: "One", score: 8.5, friends: 7 }, { id: "t2", name: "Two", score: null, friends: null }],
  });
  assert.deepEqual(bars.get("b"), { id: "b", hue: 0, tint: 0, tracks: [{ id: "t3", name: "Three", score: null, friends: null }] });
});
