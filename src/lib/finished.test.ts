import assert from "node:assert/strict";
import test from "node:test";
import { albumProgress, scoredPerAlbum, splitFinished, type TrackScoreRow } from "./finished";

const score = (album: string | null): TrackScoreRow => ({ rating: 10, replay_value: null, track: album ? { album_id: album } : null });
const row = (id: string, count: number | null) => ({ album: { id, tracks: count == null ? null : [{ count }] } });

test("an album counts as finished only when every track has a score", () => {
  const scored = scoredPerAlbum([score("half"), score("full"), score("full"), score(null)]);
  const { finished, unfinished } = splitFinished([row("half", 2), row("full", 2), row("none", 3), { album: null }], scored);
  assert.deepEqual(finished.map((r) => r.album!.id), ["full"]);
  assert.deepEqual(unfinished.map((r) => r.album!.id), ["half", "none"]);
});

test("an album with no known tracks is never finished", () => {
  assert.equal(splitFinished([row("a", 0), row("b", null)], new Map([["a", 3], ["b", 3]])).finished.length, 0);
});

test("progress reads as tracks scored out of the total", () => {
  assert.equal(albumProgress({ id: "a", tracks: [{ count: 12 }] }, new Map([["a", 5]])).label, "5 of 12 tracks rated");
});
