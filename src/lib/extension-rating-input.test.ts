import assert from "node:assert/strict";
import test from "node:test";
import { detailColumns, parseExtensionRatingInput as parse } from "./extension/ratingInput";

test("a field that wasn't sent is left out, so it isn't written", () => {
  assert.deepEqual(parse({ spotifyTrackId: "x", notes: " outro " }), { notes: "outro" });
  assert.deepEqual(parse({ rating: 7.256 }), { rating: 7.26 });
  assert.deepEqual(detailColumns({ rating: 7 }), {});
  assert.deepEqual(detailColumns({ replayValue: null, notes: "a" }), { replay_value: null, notes: "a" });
});

test("a field sent as null or empty is cleared", () => {
  assert.deepEqual(parse({ rating: null }), { rating: null });
  assert.deepEqual(parse({ rating: "" }), { rating: null });
  assert.deepEqual(parse({ replayValue: null, notes: null }), { replayValue: null, notes: null });
  assert.deepEqual(parse({ replayValue: "", notes: "  " }), { replayValue: null, notes: null });
});

test("extensions already installed send all three, and mean all three", () => {
  assert.deepEqual(parse({ rating: 8, replayValue: "High", notes: null }), { rating: 8, replayValue: "High", notes: null });
  assert.deepEqual(parse({ rating: null, replayValue: null, notes: null }), { rating: null, replayValue: null, notes: null });
});

test("a request that changes nothing or isn't valid is refused", () => {
  for (const bad of [null, "x", {}, { spotifyTrackId: "x" }, { rating: 11 }, { rating: -1 }, { rating: "abc" }, { rating: " " }, { rating: [] }, { rating: false }, { replayValue: "Sometimes" }, { notes: {} }, { notes: "a".repeat(1001) }])
    assert.equal(parse(bad), null, JSON.stringify(bad));
});
