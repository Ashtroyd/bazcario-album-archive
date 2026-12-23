import assert from "node:assert/strict";
import test from "node:test";
import { normalizeRatingInput } from "./ratingInput";

test("keeps valid scores and rounds them to two decimals", () => {
  assert.equal(normalizeRatingInput("9.25"), "9.25");
  assert.equal(normalizeRatingInput("8.999"), "9");
});

test("reads a missing decimal point instead of saving 10", () => {
  assert.equal(normalizeRatingInput("87"), "8.7");
  assert.equal(normalizeRatingInput("99"), "9.9");
  assert.equal(normalizeRatingInput("875"), "8.75");
  assert.equal(normalizeRatingInput("8,7"), "8.7");
  assert.equal(normalizeRatingInput("10"), "10");
  assert.equal(normalizeRatingInput("100"), "10");
});

test("never guesses at other numbers above ten, and never goes below zero", () => {
  assert.equal(normalizeRatingInput("12.5"), null);
  assert.equal(normalizeRatingInput("8700"), null);
  assert.equal(normalizeRatingInput("-4"), "0");
});

test("preserves clearing and rejects non-numeric scores", () => {
  assert.equal(normalizeRatingInput("  "), "");
  assert.equal(normalizeRatingInput("not a score"), null);
});
