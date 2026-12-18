import assert from "node:assert/strict";
import test from "node:test";
import { normalizeReleaseDate, pauseSeconds } from "./artist-releases";

test("normalizeReleaseDate pads year and month precision dates", () => {
  assert.equal(normalizeReleaseDate("2024"), "2024-01-01");
  assert.equal(normalizeReleaseDate("2024-05"), "2024-05-01");
  assert.equal(normalizeReleaseDate("2024-05-17"), "2024-05-17");
});

test("pauseSeconds follows Retry-After within sensible bounds", () => {
  assert.equal(pauseSeconds(null), 2 * 60 * 60);
  assert.equal(pauseSeconds(30), 15 * 60);
  assert.equal(pauseSeconds(3 * 60 * 60), 3 * 60 * 60);
  assert.equal(pauseSeconds(7 * 24 * 60 * 60), 24 * 60 * 60);
});
