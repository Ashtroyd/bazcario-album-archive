import assert from "node:assert/strict";
import test from "node:test";
import type { TrackEntry } from "@/components/album/types";
import { checkUndo, undoChange, undoFields } from "./undoScore";

const blank: TrackEntry = { rating: null, replay: null, notes: "" };
const five: TrackEntry = { ...blank, rating: 5 };
const seven: TrackEntry = { ...blank, rating: 7 };

test("undoing a score leaves a note and replay value that arrived since", () => {
  assert.deepEqual(undoChange({ before: five, after: seven }, { rating: 7, replay: "High", notes: "from my phone" }), { rating: 5 });
});

test("undoing a score and note together keeps your own later note", () => {
  const action = { before: { ...five, notes: "old" }, after: { ...seven, notes: "new" } };
  assert.deepEqual(undoChange(action, { ...seven, notes: "newer" }), { rating: 5 });
  assert.deepEqual(undoChange(action, { ...seven, notes: "new" }), { rating: 5, notes: "old" });
});

test("a score changed or cleared since is left alone", () => {
  assert.deepEqual(undoChange({ before: five, after: seven }, { ...blank, rating: 9 }), {});
  assert.deepEqual(undoChange({ before: { ...five, notes: "old" }, after: seven }, blank), {});
});

test("a first score is only taken back while the track holds exactly that", () => {
  const first = { before: blank, after: seven };
  assert.deepEqual(undoChange(first, seven), blank);
  assert.deepEqual(undoChange(first, { ...seven, notes: "later" }), {});
  assert.deepEqual(undoChange(first, { ...seven, replay: "Low" }), {});
  assert.deepEqual(undoChange(first, { ...seven, rating: 8 }), {});
});

test("undoing a clear brings back the row that was removed, unless it was scored again", () => {
  const removed: TrackEntry = { rating: 8, replay: "High", notes: "newer than the page" };
  assert.deepEqual(undoChange({ before: removed, after: blank }, blank), removed);
  assert.deepEqual(undoChange({ before: removed, after: blank }, five), {});
});

test("scores and notes are compared as the server stores them", () => {
  assert.deepEqual(undoChange({ before: five, after: { ...blank, rating: 7.299999, notes: "hi " } }, { ...blank, rating: 7.3, notes: "hi" }), { rating: 5, notes: "" });
});

test("the server's newer score stops the undo but not your own later note", () => {
  const action = { before: five, after: seven };
  assert.deepEqual(checkUndo(action, ["rating"], { rating: 5, notes: "mine" }, { ...blank, rating: 9 }), { send: { notes: "mine" }, refused: true, nothingUndone: true });
  assert.deepEqual(checkUndo(action, ["rating"], { rating: 5 }, { ...seven, notes: "theirs" }), { send: { rating: 5 }, refused: false, nothingUndone: false });
});

test("trying again after a lost answer isn't mistaken for a newer change", () => {
  assert.equal(checkUndo({ before: five, after: seven }, ["rating"], { rating: 5 }, five).refused, false);
  assert.equal(checkUndo({ before: blank, after: seven }, ["rating"], { rating: null }, blank).refused, false);
});

test("a field changed again here before the undo was sent is no longer part of it", () => {
  assert.deepEqual(undoFields(["rating", "notes"], { notes: "newest" }), ["rating"]);
  assert.deepEqual(undoFields(["rating", "notes"], { rating: null }), []);
});
