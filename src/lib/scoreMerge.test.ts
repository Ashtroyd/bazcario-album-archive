import assert from "node:assert/strict";
import test from "node:test";
import type { TrackEntry } from "@/components/album/types";
import { mergeServerScores } from "./scoreMerge";

const entry = (rating: number | null, notes = ""): TrackEntry => ({ rating, replay: null, notes });
const none = () => false;

test("scores given on another device are taken in, and cleared ones go", () => {
  const before = { a: entry(null), b: entry(6), c: entry(7) };
  const after = { a: entry(8, "bridge"), b: entry(null), c: entry(7) };
  const merged = mergeServerScores({ entries: before, before, after, unsaved: none });
  assert.deepEqual(merged.entries, after);
  assert.deepEqual(merged.news, ["a", "b"]);
});

test("a change that is on its way or didn't save stays, while other tracks update", () => {
  const before = { a: entry(null), b: entry(null) };
  const entries = { a: entry(9), b: entry(null) };
  const merged = mergeServerScores({ entries, before, after: { a: entry(4), b: entry(5) }, unsaved: (id) => id === "a" });
  assert.deepEqual(merged.entries, { a: entry(9), b: entry(5) });
  // The server does hold a score for it, which is what earns friends' scores.
  assert.deepEqual(merged.news, ["a", "b"]);
});

test("an answer from before your last save doesn't undo it", () => {
  const entries = { a: entry(9) };
  const merged = mergeServerScores({ entries, before: { a: entry(null) }, after: { a: entry(null) }, unsaved: none });
  assert.equal(merged.entries, entries);
  assert.deepEqual(merged.news, []);
});

test("your own save coming back changes nothing", () => {
  const entries = { a: entry(9) };
  assert.equal(mergeServerScores({ entries, before: { a: entry(null) }, after: { a: entry(9) }, unsaved: none }).entries, entries);
});
