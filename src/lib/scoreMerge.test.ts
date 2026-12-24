import assert from "node:assert/strict";
import test from "node:test";
import type { TrackEntry } from "@/components/album/types";
import { mergeServerScores } from "./scoreMerge";

const entry = (rating: number | null, notes = ""): TrackEntry => ({ rating, replay: null, notes });
const none = () => ({});

test("scores given on another device are taken in, and cleared ones go", () => {
  const before = { a: entry(null), b: entry(6), c: entry(7) };
  const after = { a: entry(8, "bridge"), b: entry(null), c: entry(7) };
  const merged = mergeServerScores({ entries: before, before, after, pending: none });
  assert.deepEqual(merged.entries, after);
  assert.deepEqual(merged.news, ["a", "b"]);
});

test("a change that is on its way or didn't save stays, while other tracks update", () => {
  const before = { a: entry(null), b: entry(null) };
  const entries = { a: entry(9), b: entry(null) };
  const merged = mergeServerScores({ entries, before, after: { a: entry(4), b: entry(5) }, pending: (id) => (id === "a" ? { rating: 9 } : {}) });
  assert.deepEqual(merged.entries, { a: entry(9), b: entry(5) });
  // The server does hold a score for it, which is what earns friends' scores.
  assert.deepEqual(merged.news, ["a", "b"]);
});

test("an answer from before your last save doesn't undo it", () => {
  const entries = { a: entry(9) };
  const merged = mergeServerScores({ entries, before: { a: entry(null) }, after: { a: entry(null) }, pending: none });
  assert.equal(merged.entries, entries);
  assert.deepEqual(merged.news, []);
});

test("your own save coming back changes nothing", () => {
  const entries = { a: entry(9) };
  assert.equal(mergeServerScores({ entries, before: { a: entry(null) }, after: { a: entry(9) }, pending: none }).entries, entries);
});

test("an unsaved note stays while a newer score from another device shows", () => {
  const merged = mergeServerScores({ entries: { a: entry(5, "bridge") }, before: { a: entry(5) }, after: { a: entry(9.5) }, pending: () => ({ notes: "bridge" }) });
  assert.deepEqual(merged.entries, { a: entry(9.5, "bridge") });
});

test("a score cleared on another device goes, even with an unsaved note here", () => {
  const merged = mergeServerScores({ entries: { a: entry(5, "bridge") }, before: { a: entry(5) }, after: { a: entry(null) }, pending: () => ({ notes: "bridge" }) });
  assert.deepEqual(merged.entries, { a: entry(null) });
});

test("clearing a score here isn't undone by a newer one from before it", () => {
  const merged = mergeServerScores({ entries: { a: entry(null) }, before: { a: entry(5) }, after: { a: entry(9, "phone") }, pending: () => ({ rating: null }) });
  assert.deepEqual(merged.entries, { a: entry(null) });
});
