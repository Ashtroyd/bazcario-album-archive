import assert from "node:assert/strict";
import test from "node:test";
import { albumShape, albumStory, biggestSplit, listNames, shortNames, trackScore, type StoryTrack } from "./albumStory";

const tracks = (scores: (number | null)[]): StoryTrack[] => scores.map((score, i) => ({ id: String(i), name: `T${i + 1}`, score }));

test("shape names a clear pattern and stays quiet otherwise", () => {
  assert.equal(albumShape([9, 9, 7, 7, 6, 6]), "Front-loaded.");
  assert.equal(albumShape([6, 6, 7, 7, 9, 9]), "Gets better as it goes.");
  assert.equal(albumShape([6, 6, 9, 9, 6, 6]), "Peaks in the middle.");
  assert.equal(albumShape([9, 9, 6, 6, 9, 9]), "Dips in the middle.");
  assert.equal(albumShape([7, 7.2, 7.4, 7.1, 7, 7.3]), "Steady all the way through.");
  assert.equal(albumShape([4, 9, 9, 4, 4, 9]), null);
  assert.equal(albumShape([9, 5, 1]), null);
});

test("the story waits for every track", () => {
  assert.equal(albumStory(tracks([8, null]), []), "");
  assert.equal(albumStory([], []), "");
});

test("the story names the best tracks and the biggest split", () => {
  assert.equal(
    albumStory(tracks([8, 9, 5.1]), [{ name: "Jo", scores: { "2": 9.1 } }, { name: "Theo", scores: { "0": 6 } }]),
    "Best: T2. T3 splits you and Jo, 5.1 against 9.1.",
  );
  assert.equal(albumStory(tracks([7, 7, 7]), []), "");
  assert.equal(albumStory([{ id: "a", name: "SIREN!!", score: 9 }, { id: "b", name: "RGB", score: 6 }], []), "Best: SIREN!!");
});

test("small gaps are not a split", () => {
  assert.equal(biggestSplit(tracks([8]), [{ name: "Jo", scores: { "0": 6.1 } }]), null);
});

test("scores and names read naturally", () => {
  assert.deepEqual([7, 8.4, 9.25, 7.05, 10].map(trackScore), ["7.0", "8.4", "9.25", "7.05", "10.0"]);
  assert.deepEqual(shortNames(["Sam Rivers", "Sam Hope", "Kit"]), ["Sam Rivers", "Sam Hope", "Kit"]);
  assert.deepEqual(shortNames(["Priya Nair", "Jo Okonkwo"]), ["Priya", "Jo"]);
  assert.equal(listNames(["Priya", "Theo", "Jo"]), "Priya, Theo and Jo");
  assert.equal(listNames(["Priya", "Theo"]), "Priya and Theo");
});
