import assert from "node:assert/strict";
import test from "node:test";
import { buildGroupRows, groupHighlights, parseGroupParam, toggleGroupMember } from "./groupCompare";

const tracks = [
  { id: "t2", name: "Two", order: 2 },
  { id: "t1", name: "One", order: 1 },
  { id: "t3", name: "Three", order: 3 },
];
const scores = new Map([
  ["me", new Map([["t1", 8], ["t2", 9], ["t3", 5]])],
  ["a", new Map([["t1", 8], ["t2", 4]])],
  ["b", new Map([["t1", 7.5], ["t2", 6]])],
]);

test("buildGroupRows orders tracks and works out averages and spread", () => {
  const rows = buildGroupRows(tracks, ["me", "a", "b"], scores);
  assert.deepEqual(rows.map((r) => r.id), ["t1", "t2", "t3"]);
  assert.deepEqual(rows[0], { id: "t1", name: "One", order: 1, scores: [8, 8, 7.5], average: 7.83, spread: 0.5 });
  assert.equal(rows[1].spread, 5);
  assert.deepEqual(rows[2].scores, [5, null, null]);
  assert.equal(rows[2].spread, null);
});

test("groupHighlights picks divisive and consensus tracks", () => {
  const rows = buildGroupRows(tracks, ["me", "a", "b"], scores);
  const { divisive, consensus } = groupHighlights(rows);
  assert.equal(divisive?.id, "t2");
  assert.equal(consensus?.id, "t1");
  assert.deepEqual(groupHighlights(rows.slice(2)), { divisive: null, consensus: null });
});

test("parseGroupParam keeps only allowed ids, once, up to 8", () => {
  assert.equal(parseGroupParam(undefined, ["a"]), null);
  assert.deepEqual(parseGroupParam("b,x,a,b", ["a", "b"]), ["b", "a"]);
  const many = Array.from({ length: 10 }, (_, i) => `f${i}`);
  assert.equal(parseGroupParam(many.join(","), many)?.length, 8);
});

test("toggleGroupMember adds and removes", () => {
  assert.deepEqual(toggleGroupMember(["a"], "b"), ["a", "b"]);
  assert.deepEqual(toggleGroupMember(["a", "b"], "a"), ["b"]);
});
