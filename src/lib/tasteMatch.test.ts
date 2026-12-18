import assert from "node:assert/strict";
import test from "node:test";
import { albumAgreement, computeTasteMatch, matchWords, suggestFromFriend } from "./tasteMatch";

test("taste match is symmetric and counts shared tracks", () => {
  const a = new Map([["t1", 8], ["t2", 6], ["t3", 9]]);
  const b = new Map([["t1", 6], ["t2", 6], ["t4", 1]]);
  assert.deepEqual(computeTasteMatch(a, b), { matchPct: 90, sharedTracks: 2 });
  assert.deepEqual(computeTasteMatch(b, a), computeTasteMatch(a, b));
  assert.deepEqual(computeTasteMatch(a, new Map()), { matchPct: null, sharedTracks: 0 });
});

test("albumAgreement finds the closest and furthest shared albums", () => {
  const shared = [
    { albumId: "1", title: "A", mine: 8, theirs: 8.2 },
    { albumId: "2", title: "B", mine: 9, theirs: 5 },
    { albumId: "3", title: "C", mine: 7, theirs: 6 },
  ];
  const { closest, furthest } = albumAgreement(shared);
  assert.equal(closest?.title, "A");
  assert.equal(furthest?.title, "B");
  assert.deepEqual(albumAgreement([shared[0]]), { closest: shared[0], furthest: null });
});

test("suggestFromFriend skips albums you rated and low scores", () => {
  const theirs = [
    { albumId: "1", title: "A", score: 9 },
    { albumId: "2", title: "B", score: 8.5 },
    { albumId: "3", title: "C", score: 7.9 },
    { albumId: "4", title: "D", score: 9.5 },
  ];
  assert.deepEqual(suggestFromFriend(theirs, new Set(["4"])).map((a) => a.albumId), ["1", "2"]);
});

test("matchWords follows the colour bands", () => {
  assert.equal(matchWords(null), null);
  assert.equal(matchWords(92), "Near-identical taste");
  assert.equal(matchWords(75), "Very similar taste");
  assert.equal(matchWords(60), "Some common ground");
  assert.equal(matchWords(40), "Very different ears");
});
