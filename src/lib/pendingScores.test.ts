import assert from "node:assert/strict";
import test from "node:test";
import type { TrackEntry } from "@/components/album/types";
import { applyChange, changedFields, isEmpty, owedAfterFailure } from "./pendingScores";

const five: TrackEntry = { rating: 5, replay: "High", notes: "bridge" };
const blank: TrackEntry = { rating: null, replay: null, notes: "" };

test("only what differs from the page counts as changed", () => {
  assert.deepEqual(changedFields(five, { rating: 5, notes: "outro" }), { notes: "outro" });
  assert.deepEqual(changedFields(five, { replay: null }), { replay: null });
  assert.ok(isEmpty(changedFields(five, { ...five })));
});

test("clearing a score clears its replay value and note, and undoing it brings all three back", () => {
  const cleared = changedFields(five, { rating: null });
  assert.deepEqual(cleared, blank);
  assert.deepEqual(applyChange(five, cleared), blank);
  assert.deepEqual(changedFields(blank, five), five);
});

test("a clear covers a note the page doesn't show, so a score right after it doesn't keep it", () => {
  const cleared = changedFields({ ...blank, rating: 5 }, { rating: null });
  assert.deepEqual({ ...cleared, ...changedFields(blank, { rating: 6 }) }, { rating: 6, replay: null, notes: "" });
  assert.ok(isEmpty(changedFields(blank, { rating: null })));
});

test("a note has nowhere to go without a score", () => {
  assert.deepEqual(applyChange(blank, { notes: "bridge" }), blank);
  assert.deepEqual(applyChange(blank, { rating: 8, notes: "bridge" }), { rating: 8, replay: null, notes: "bridge" });
});

test("a failed save stays owed with its latest values, and adds nothing else", () => {
  assert.deepEqual(owedAfterFailure({ notes: "one" }, {}, false), { notes: "one" });
  assert.deepEqual(owedAfterFailure({ rating: 6, notes: "one" }, { notes: "two" }, false), { rating: 6, notes: "two" });
});

test("scoring again after a failed clear still removes the old note", () => {
  assert.deepEqual(owedAfterFailure(changedFields(five, { rating: null }), { rating: 7 }, false), { rating: 7, replay: null, notes: "" });
});

test("a note for a score cleared elsewhere is dropped, unless a new score goes with it", () => {
  assert.deepEqual(owedAfterFailure({ notes: "bridge" }, { replay: "Low" }, true), {});
  assert.deepEqual(owedAfterFailure({ notes: "bridge" }, { rating: 8 }, true), { rating: 8, notes: "bridge" });
});
