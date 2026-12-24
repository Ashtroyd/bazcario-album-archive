import assert from "node:assert/strict";
import test from "node:test";
import type { RatingRow, Side } from "@/components/compare/CompareParts";
import { visibleFriend, visibleGroup } from "./compareVisibility";

const side = (rating: number | null): Side => ({ rating, replay: "High", notes: `note ${rating}` });
const sides = (scores: Record<string, number | null>) =>
  new Map(Object.entries(scores).map(([id, n]) => [id, side(n)]));
const rating: RatingRow = {
  user_id: "friend",
  overall_rating: 7.77,
  first_listen_date: "2026-01-02",
  favorite_track_id: "t1",
  least_favorite_track_id: "t2",
  notes: "Album note",
};
const theirs = sides({ t1: 9.11, t2: 6.22, t3: 8.33 });

test("nothing scored by the viewer hides every score, replay value and note", () => {
  const v = visibleFriend(new Map(), theirs, rating);
  assert.equal(v.sides.size, 0);
  assert.deepEqual([...v.hiddenTrackIds], ["t1", "t2", "t3"]);
  assert.equal(v.overallHidden, true);
  assert.equal(v.viewerHasScored, false);
  assert.equal(v.hasData, true);
  assert.deepEqual(v.rating, { ...rating, overall_rating: null, favorite_track_id: null, least_favorite_track_id: null });
});

test("some scored shows only those tracks", () => {
  const v = visibleFriend(sides({ t1: 5 }), theirs, rating);
  assert.deepEqual([...v.sides], [["t1", side(9.11)]]);
  assert.deepEqual([...v.hiddenTrackIds], ["t2", "t3"]);
  assert.equal(v.viewerHasScored, true);
});

test("all scored shows everything unchanged", () => {
  const v = visibleFriend(sides({ t1: 5, t2: 6, t3: 7 }), theirs, rating);
  assert.deepEqual(v.sides, theirs);
  assert.equal(v.hiddenTrackIds.size, 0);
  assert.equal(v.overallHidden, false);
  assert.deepEqual(v.rating, rating);
});

test("a friend who scored fewer tracks has nothing hidden", () => {
  const v = visibleFriend(sides({ t1: 5, t2: 6 }), sides({ t1: 9 }), rating);
  assert.equal(v.hiddenTrackIds.size, 0);
  assert.equal(v.rating?.overall_rating, 7.77);
});

test("a track neither has scored isn't hidden", () => {
  const v = visibleFriend(sides({ t1: 5, t2: null }), sides({ t1: 9, t2: null }), rating);
  assert.equal(v.hiddenTrackIds.size, 0);
});

test("0 counts as a score on both sides", () => {
  assert.equal(visibleFriend(sides({ t1: 0 }), sides({ t1: 9 }), rating).hiddenTrackIds.size, 0);
  assert.equal(visibleFriend(sides({ t1: 0 }), sides({ t1: 9 }), rating).viewerHasScored, true);
  assert.deepEqual([...visibleFriend(new Map(), sides({ t1: 0 }), rating).hiddenTrackIds], ["t1"]);
});

test("a viewer's row without a score doesn't reveal the track", () => {
  const v = visibleFriend(sides({ t1: null }), sides({ t1: 9 }), rating);
  assert.deepEqual([...v.hiddenTrackIds], ["t1"]);
  assert.equal(v.viewerHasScored, false);
});

test("one hidden track hides the album score", () => {
  const v = visibleFriend(sides({ t1: 5, t2: 6 }), theirs, rating);
  assert.deepEqual([...v.hiddenTrackIds], ["t3"]);
  assert.equal(v.overallHidden, true);
  assert.equal(v.rating?.overall_rating, null);
});

test("a favourite on a hidden track is left out, and the rest stays", () => {
  const v = visibleFriend(sides({ t2: 6 }), theirs, rating);
  assert.equal(v.rating?.favorite_track_id, null);
  assert.equal(v.rating?.least_favorite_track_id, "t2");
  assert.equal(v.rating?.notes, "Album note");
  assert.equal(v.rating?.first_listen_date, "2026-01-02");
});

test("a friend with nothing on the album has no data", () => {
  assert.equal(visibleFriend(sides({ t1: 5 }), new Map(), null).hasData, false);
});

test("a group hides each friend's unearned tracks and their album score", () => {
  const scores = new Map([
    ["me", new Map([["t1", 0]])],
    ["a", new Map([["t1", 8], ["t2", 4]])],
    ["b", new Map([["t1", 7]])],
  ]);
  const group = visibleGroup("me", ["me", "a", "b", "c"], scores, new Map([["me", 0], ["a", 6], ["b", 7]]));
  assert.deepEqual([...group.scores.get("a")!], [["t1", 8]]);
  assert.deepEqual([...group.scores.get("me")!], [["t1", 0]]);
  assert.deepEqual([...group.hidden], [["a", new Set(["t2"])]]);
  assert.deepEqual(group.overall, [0, null, 7, null]);
});

test("a group hides everything a friend scored when the viewer has scored nothing", () => {
  const group = visibleGroup("me", ["me", "a"], new Map([["a", new Map([["t1", 8]])]]), new Map([["a", 8]]));
  assert.equal(group.scores.get("a")!.size, 0);
  assert.deepEqual(group.overall, [null, null]);
});
