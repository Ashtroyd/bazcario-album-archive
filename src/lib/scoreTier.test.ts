import assert from "node:assert/strict";
import test from "node:test";
import { averageScore, ratingProgress, scoreTier, toggleHalf } from "./scoreTier";

test("tiers follow the score bands, including both ends", () => {
  const cases: [number, string][] = [
    [10, "Essential"], [9, "Essential"], [8.99, "Great"], [8, "Great"], [7.43, "Good"],
    [6, "Decent"], [5.5, "Mixed"], [4.99, "Weak"], [3, "Weak"], [2.99, "Poor"], [0, "Poor"],
  ];
  for (const [score, label] of cases) assert.equal(scoreTier(score), label, String(score));
});

test("tiers match the rounded score that is displayed", () => {
  assert.equal(scoreTier(8.999), "Essential");
  assert.equal(scoreTier(8.994), "Great");
});

test("no tier without a score", () => {
  assert.equal(scoreTier(null), null);
  assert.equal(scoreTier(undefined), null);
  assert.equal(scoreTier(Number.NaN), null);
});

test("progress is a draft until every track is rated", () => {
  assert.deepEqual(ratingProgress(7, 12), { rated: 7, total: 12, complete: false, label: "7 of 12 tracks rated" });
  assert.equal(ratingProgress(12, 12).complete, true);
  assert.equal(ratingProgress(0, 0).complete, false);
  assert.equal(ratingProgress(1, 1).label, "1 of 1 track rated");
});

test("average ignores missing scores and rounds to two decimals", () => {
  assert.equal(averageScore([8, 9, null, 7.25]), 8.08);
  assert.equal(averageScore([null, undefined]), null);
});

test("the half-point toggle adds and removes a half, capped at 10", () => {
  assert.equal(toggleHalf(7), 7.5);
  assert.equal(toggleHalf(7.5), 7);
  assert.equal(toggleHalf(7.3), 7.5);
  assert.equal(toggleHalf(10), 10);
});
