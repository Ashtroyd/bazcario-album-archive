import assert from "node:assert/strict";
import test from "node:test";
import { albumChanges, earlierScores } from "./earlierScores";

const at = (score: number, day: number) => ({ score, scoredAt: `2026-01-0${day}T00:00:00Z` });

test("earlier scores come oldest first", () => {
  assert.deepEqual(earlierScores([at(7, 2), at(5, 1)], 9), [at(5, 1), at(7, 2)]);
  assert.deepEqual(earlierScores([], 9), []);
});

test("clearing and undoing, or changing back, is not a change", () => {
  assert.deepEqual(earlierScores([at(5, 1)], 5), []);
  assert.deepEqual(earlierScores([at(5, 1), at(5, 2)], 8), [at(5, 1)]);
});

test("a cleared track still lists what it had", () => {
  assert.deepEqual(earlierScores([at(5, 1)], null), [at(5, 1)]);
});

test("album changes compare first scores with today's", () => {
  const { changed, first } = albumChanges([
    { id: "a", name: "A", score: 8, earlier: [at(6, 1), at(7, 2)] },
    { id: "b", name: "B", score: 4, earlier: [at(8, 1)] },
    { id: "c", name: "C", score: 7, earlier: [] },
    { id: "d", name: "D", score: null, earlier: [at(2, 1)] },
  ]);
  assert.deepEqual(changed.map((c) => [c.name, c.from, c.to]), [["B", 8, 4], ["A", 6, 8]]);
  assert.equal(first, 7);
  // Back where it started after a detour: nothing to report.
  assert.deepEqual(albumChanges([{ id: "a", name: "A", score: 6, earlier: [at(6, 1), at(7, 2)] }]).changed, []);
});
