import assert from "node:assert/strict";
import test from "node:test";
import { groupByMonth, isValidListenDate, scoreHistory, sparklineDomain, sparklinePoints } from "./diary";

const today = new Date("2026-12-18T12:00:00Z");

test("listen dates must be real and not in the future", () => {
  assert.equal(isValidListenDate("2026-12-18", today), true);
  assert.equal(isValidListenDate("2026-12-19", today), true);
  assert.equal(isValidListenDate("2026-12-20", today), false);
  assert.equal(isValidListenDate("2026-02-30", today), false);
  assert.equal(isValidListenDate("1899-12-31", today), false);
  assert.equal(isValidListenDate("18/12/2026", today), false);
});

test("groupByMonth keeps newest-first order", () => {
  const groups = groupByMonth([
    { listened_on: "2026-12-03", score: null },
    { listened_on: "2026-12-01", score: 7 },
    { listened_on: "2026-11-30", score: 8 },
  ]);
  assert.deepEqual(groups.map((g) => [g.key, g.label, g.items.length]), [
    ["2026-12", "December 2026", 2],
    ["2026-11", "November 2026", 1],
  ]);
});

test("scoreHistory sorts oldest first and skips unscored listens", () => {
  assert.deepEqual(
    scoreHistory([
      { listened_on: "2026-12-01", score: "7.50" },
      { listened_on: "2026-10-01", score: null },
      { listened_on: "2026-11-01", score: 6 },
    ]),
    [
      { date: "2026-11-01", score: 6 },
      { date: "2026-12-01", score: 7.5 },
    ],
  );
});

test("sparklinePoints maps 0–10 onto the box", () => {
  assert.equal(sparklinePoints([0, 10], 100, 20, 0), "0,20 100,0");
  assert.equal(sparklinePoints([5], 100, 20, 0), "50,10");
  assert.equal(sparklinePoints([], 100, 20), "");
});

test("sparklineDomain zooms to the data but stays within 0–10", () => {
  assert.deepEqual(sparklineDomain([7.1, 8.42]), [6, 9]);
  assert.deepEqual(sparklineDomain([9.9, 10]), [8, 10]);
  assert.deepEqual(sparklineDomain([0.2]), [0, 2]);
  assert.equal(sparklinePoints([6, 9], 100, 20, 0, [6, 9]), "0,20 100,0");
});
