import assert from "node:assert/strict";
import test from "node:test";
import type { TrackEntry } from "@/components/album/types";
import { mergeServerScores } from "./scoreMerge";

const entry = (rating: number | null, notes = ""): TrackEntry => ({ rating, replay: null, notes });
const none = () => ({});

test("scores given on another device are taken in, and cleared ones go", () => {
  const before = { a: entry(null), b: entry(6), c: entry(7) };
  const after = { a: entry(8, "bridge"), b: entry(null), c: entry(7) };
  const merged = mergeServerScores({ entries: before, held: after, readAt: 1, savedAt: {}, pending: none });
  assert.deepEqual(merged.entries, after);
  assert.deepEqual(merged.current, ["a", "b", "c"]);
});

test("a change that is on its way or didn't save stays, while other tracks update", () => {
  const entries = { a: entry(9), b: entry(null) };
  const merged = mergeServerScores({ entries, held: { a: entry(4), b: entry(5) }, readAt: 1, savedAt: {}, pending: (id) => (id === "a" ? { rating: 9 } : {}) });
  assert.deepEqual(merged.entries, { a: entry(9), b: entry(5) });
  // The server does hold a score for it, which is what earns friends' scores.
  assert.deepEqual(merged.current, ["a", "b"]);
});

test("an answer from before your last save doesn't undo it", () => {
  const entries = { a: entry(9) };
  const merged = mergeServerScores({ entries, held: { a: entry(6) }, readAt: 1, savedAt: { a: 2 }, pending: none });
  assert.equal(merged.entries, entries);
  assert.deepEqual(merged.current, []);
});

test("your own save coming back changes nothing", () => {
  const entries = { a: entry(9) };
  assert.equal(mergeServerScores({ entries, held: { a: entry(9) }, readAt: 1, savedAt: {}, pending: none }).entries, entries);
});

test("an unsaved note stays while a newer score from another device shows", () => {
  const merged = mergeServerScores({ entries: { a: entry(5, "bridge") }, held: { a: entry(9.5) }, readAt: 1, savedAt: {}, pending: () => ({ notes: "bridge" }) });
  assert.deepEqual(merged.entries, { a: entry(9.5, "bridge") });
});

test("a score cleared on another device goes, even with an unsaved note here", () => {
  const merged = mergeServerScores({ entries: { a: entry(5, "bridge") }, held: { a: entry(null) }, readAt: 1, savedAt: {}, pending: () => ({ notes: "bridge" }) });
  assert.deepEqual(merged.entries, { a: entry(null) });
});

test("clearing a score here isn't undone by a newer one from before it", () => {
  const merged = mergeServerScores({ entries: { a: entry(null) }, held: { a: entry(9, "phone") }, readAt: 1, savedAt: {}, pending: () => ({ rating: null }) });
  assert.deepEqual(merged.entries, { a: entry(null) });
});

test("a score put back on another device after your save is taken in, though the server said it before", () => {
  const merged = mergeServerScores({ entries: { a: entry(8), b: entry(3) }, held: { a: entry(5), b: entry(4) }, readAt: 2, savedAt: { a: 2, b: 3 }, pending: none });
  assert.deepEqual(merged.entries, { a: entry(5), b: entry(3) });
  assert.deepEqual(merged.current, ["a"]);
});
