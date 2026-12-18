import assert from "node:assert/strict";
import test from "node:test";
import { buildChart, chartFacets, isSameSet, moveItem, parseChartScope, type ChartRow } from "./lists";

test("moveItem swaps neighbours and stops at the ends", () => {
  assert.deepEqual(moveItem(["a", "b", "c"], "b", "up"), ["b", "a", "c"]);
  assert.deepEqual(moveItem(["a", "b", "c"], "b", "down"), ["a", "c", "b"]);
  assert.deepEqual(moveItem(["a", "b"], "a", "up"), ["a", "b"]);
  assert.deepEqual(moveItem(["a", "b"], "x", "down"), ["a", "b"]);
});

test("isSameSet only accepts a reordering", () => {
  assert.equal(isSameSet(["a", "b"], ["b", "a"]), true);
  assert.equal(isSameSet(["a", "b"], ["a", "a"]), false);
  assert.equal(isSameSet(["a", "b"], ["a", "b", "c"]), false);
});

const row = (id: string, score: number, year: number | null, title = id): ChartRow => ({
  album_id: id, score, title, artist: "X", release_year: year, cover_image_url: null,
});
const rows = [row("a", 8, 2015, "Zulu"), row("b", 9.5, 2023), row("c", 8, 2019, "Alpha"), row("d", 6, null)];

test("charts rank by score, then title, within the scope", () => {
  assert.deepEqual(buildChart(rows, { kind: "all" }).map((r) => r.album_id), ["b", "c", "a", "d"]);
  assert.deepEqual(buildChart(rows, { kind: "decade", value: "2010s" }).map((r) => r.album_id), ["c", "a"]);
  assert.deepEqual(buildChart(rows, { kind: "year", value: 2023 }).map((r) => r.album_id), ["b"]);
  assert.equal(buildChart(rows, { kind: "all" }, 2).length, 2);
});

test("chart scope parsing and facets", () => {
  assert.deepEqual(parseChartScope("decade", "2010s"), { kind: "decade", value: "2010s" });
  assert.deepEqual(parseChartScope("year", "2023"), { kind: "year", value: 2023 });
  assert.deepEqual(parseChartScope("year", "abc"), { kind: "all" });
  assert.deepEqual(chartFacets(rows), {
    decades: [["2020s", 1], ["2010s", 2]],
    years: [[2023, 1], [2019, 1], [2015, 1]],
  });
});
