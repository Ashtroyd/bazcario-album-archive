import assert from "node:assert/strict";
import test from "node:test";
import { nextUnscored, resumeIndex, stepScore, typeScore } from "./scoreDraft";

test("a step is a tenth, and stops at 0 and 10", () => {
  assert.equal(stepScore(8.6, 1), 8.7);
  assert.equal(stepScore(8.7, 1), 8.8);
  assert.equal(stepScore(8.7, -1), 8.6);
  assert.equal(stepScore(10, 1), 10);
  assert.equal(stepScore(0, -1), 0);
  assert.equal(stepScore(null, 1), 5);
  assert.equal(stepScore(null, -1), 5);
});

test("every tenth steps to its neighbour and back", () => {
  for (let n = 0; n < 100; n++) {
    assert.equal(stepScore(n / 10, 1), (n + 1) / 10);
    assert.equal(stepScore((n + 1) / 10, -1), n / 10);
  }
});

test("a score with two decimals goes to the nearest tenth in that direction", () => {
  assert.equal(stepScore(8.75, 1), 8.8);
  assert.equal(stepScore(8.75, -1), 8.7);
});

const type = (text: string) => [...text].reduce((t, key) => typeScore(t.typed, key) ?? t, { typed: "", score: null as number | null });

test("typing reads like the old box: 87 is 8.7", () => {
  assert.equal(type("8").score, 8);
  assert.equal(type("87").score, 8.7);
  assert.equal(type("8.7").score, 8.7);
  assert.equal(type("8,7").score, 8.7);
  assert.equal(type("875").score, 8.75);
  assert.equal(type("8.75").score, 8.75);
  assert.equal(type("10").score, 10);
  assert.equal(type("100").score, 10);
  assert.equal(type("0").score, 0);
  assert.equal(type(".5").score, 0.5);
});

test("a key that can't continue starts again, and other keys are left alone", () => {
  assert.equal(type("8759").score, 9);
  assert.equal(type("8.759").score, 9);
  assert.equal(type("99.").score, null);
  assert.equal(typeScore("8", "a"), null);
  assert.equal(typeScore("8", "Enter"), null);
  assert.equal(typeScore("", "Backspace"), null);
  assert.deepEqual(typeScore("87", "Backspace"), { typed: "8", score: 8 });
  assert.deepEqual(typeScore("8", "Backspace"), { typed: "", score: null });
});

test("next goes round to earlier gaps, never to the same track", () => {
  const ids = ["a", "b", "c", "d"];
  assert.equal(nextUnscored(ids, (id) => id === "c", 1), "d");
  assert.equal(nextUnscored(ids, (id) => id === "d", 2), "a");
  assert.equal(nextUnscored(ids, (id) => id !== "b", 1), null);
});

test("resume after the furthest score, else at the first gap", () => {
  assert.equal(resumeIndex([8, null, 7, null]), 3);
  assert.equal(resumeIndex([null, 8]), 0);
  assert.equal(resumeIndex([8, 9]), -1);
});
