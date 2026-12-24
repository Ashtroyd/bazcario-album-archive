import test from "node:test";
import assert from "node:assert/strict";
import { matchTracks as matchLists, sameAlbumName } from "./albumMatch";

const matchTracks = (archive: string[], spotify: string[]) =>
  matchLists(archive.map((name) => ({ name })), spotify.map((name) => ({ name })));

const straight = (n: number) => Array.from({ length: n }, (_, i) => i);

test("a title typed by hand matches Spotify's punctuation and endings", () => {
  const spotify = (name: string, ...artists: string[]) => ({ name, artists });
  assert.ok(sameAlbumName({ title: "Tideline Pt.1", artist: "NORTH PIER" }, spotify("'TIDELINE', Pt. 1", "NORTH PIER")));
  assert.ok(sameAlbumName({ title: "Orchard", artist: "Mira" }, spotify("ORCHARD - The 2nd Album", "MIRA")));
  assert.ok(sameAlbumName({ title: "Orchard", artist: "Mira" }, spotify("Orchard", "Mira", "Guest")));
  assert.ok(!sameAlbumName({ title: "Tideline Pt.1", artist: "NORTH PIER" }, spotify("'TIDELINE', Pt. 2", "NORTH PIER")));
  assert.ok(!sameAlbumName({ title: "Orchard", artist: "Mira" }, spotify("Orchard", "Someone Else")));
  assert.ok(!sameAlbumName({ title: "Orchard", artist: "Mira" }, spotify("Orchard (Live)", "Mira")));
  assert.ok(!sameAlbumName({ title: "사랑", artist: "Mira" }, spotify("이별", "Mira")));
});

test("featured artists, extra brackets and a typo still match", () => {
  assert.deepEqual(
    matchTracks(
      ["WDA", "Citrus", "Swtichblade", "Til We Go", "Citrus (feat. Bea)"],
      ["WDA (Whole Different Air) [feat. Dee]", "CITRUS", "Switchblade (feat. Ty)", "’Til We Go", "CITRUS (feat. Bea)"],
    ),
    straight(5),
  );
});

test("a different running order pairs by name", () => {
  assert.deepEqual(matchTracks(["One", "Two", "Three"], ["Three", "One", "Two"]), [2, 0, 1]);
});

test("one bonus track is allowed and left without a partner", () => {
  assert.deepEqual(matchTracks(["A1", "B1", "C1", "D1"], ["A1", "B1", "Bonus", "C1", "D1"]), [0, 1, null, 2, 3]);
});

test("repeated names keep their order", () => {
  assert.deepEqual(matchTracks(["Skit", "Song", "Skit"], ["Skit", "Song", "Skit"]), [0, 1, 2]);
});

test("different recordings and different albums don't match", () => {
  assert.equal(matchTracks(["Motto"], ["Motto (English Version)"]), null);
  assert.equal(matchTracks(["Harbour Lights"], ["Harbour Lights (Live)"]), null);
  assert.equal(matchTracks(["Interlude 1", "Song"], ["Interlude 2", "Song"]), null);
  assert.equal(matchTracks(["Pocket (ANA)", "Song"], ["Pocket (BEA)", "Song"]), null);
  assert.equal(matchTracks(["Fire", "Song"], ["Wire", "Song"]), null);
});

test("a single isn't the album, and a missing or empty track list never matches", () => {
  assert.equal(matchTracks(["Citrus"], ["Citrus", "Two", "Three", "Four"]), null);
  assert.equal(matchTracks(["Citrus", "Two"], ["Citrus"]), null);
  assert.equal(matchTracks([], []), null);
});

test("an unclear choice between two tracks is refused", () => {
  assert.equal(matchTracks(["Echo", "Echo (feat. A)"], ["Echo (feat. B)", "Echo (feat. C)"]), null);
});

test("repeated names stay in order when bonus tracks come first", () => {
  assert.deepEqual(matchTracks(["A", "Skit", "Skit", "B", "C", "D"], ["New", "A", "Skit", "Skit", "B", "C", "D"]), [null, 0, 1, 2, 3, 4, 5]);
  assert.equal(matchTracks(["Skit", "Song", "Two", "Skit", "Four"], ["Skit", "Skit", "Song", "Two", "Skit", "Four"]), null);
});

test("missing apostrophes and full stops don't matter", () => {
  assert.deepEqual(matchTracks(["Its Me", "Im Not Yours, Dont Ask", "REM"], ["It's Me", "I’m Not Yours, Don’t Ask", "R.E.M."]), straight(3));
});

test("languages, remixes and numbered parts are different recordings", () => {
  for (const [ours, theirs] of [
    ["Lantern", "Lantern (English)"],
    ["Lantern", "Lantern (한국어 버전)"],
    ["Lone Song", "Lone Song feat. Zed (Remix)"],
    ["Lone Song", "Lone Song ft. Zed - Live"],
    ["Harbour Part II", "Harbour Part III"],
    ["Harbour Side A", "Harbour Side B"],
  ]) {
    assert.equal(matchTracks([ours, "Song"], [theirs, "Song"]), null, theirs);
  }
});

test("two artists match however they are joined", () => {
  const album = { name: "Together", artists: ["Ana", "Bea"] };
  for (const artist of ["Ana & Bea", "Ana and Bea", "Ana, Bea", "Ana feat. Bea", "Ana x Bea", "Ana"]) {
    assert.ok(sameAlbumName({ title: "Together", artist }, album), artist);
  }
  assert.ok(!sameAlbumName({ title: "Together", artist: "Bea" }, album));
  assert.ok(sameAlbumName({ title: "Together", artist: "X" }, { name: "Together", artists: ["X"] }));
});

test("Version and Ver., Part and Pt. are the same words", () => {
  assert.deepEqual(
    matchTracks(["Oyster (2023 Version)", "Song, Part 2", "Tune (Instrumental)", "Rebel"], ["Oyster (2023 Ver.)", "Song, Pt. 2", "Tune (Inst.)", "REBEL (feat. Nia)"]),
    straight(4),
  );
  assert.ok(sameAlbumName({ title: "Bliss (Korean Version)", artist: "Mira" }, { name: "BLISS (Korean Ver.)", artists: ["MIRA"] }));
  assert.equal(matchTracks(["Oyster (2023 Version)", "Song"], ["Oyster (2024 Ver.)", "Song"]), null);
  assert.equal(matchTracks(["Oyster", "Song"], ["Oyster (2023 Ver.)", "Song"]), null);
});

test("equal lengths settle a differently named track, but not a different recording", () => {
  const list = (first: string, ms: number | null) => [{ name: first, durationMs: ms }, { name: "Two", durationMs: 200000 }, { name: "Three", durationMs: 210000 }];
  assert.deepEqual(matchLists(list("Fearless Heart", 180000), list("두근두근", 180900)), straight(3));
  assert.equal(matchLists(list("Fearless Heart", 180000), list("두근두근", 185000)), null);
  assert.equal(matchLists(list("Fearless Heart", null), list("두근두근", 180000)), null);
  for (const other of ["Fearless Heart (Inst.)", "Fearless Heart (Japanese Ver.)", "Fearless Heart (한국어 버전)", "Fearless Heart 2"]) {
    assert.equal(matchLists(list("Fearless Heart", 180000), list(other, 180000)), null, other);
  }
  assert.equal(
    matchLists([{ name: "A", durationMs: 1000 }, { name: "B", durationMs: 1000 }, { name: "C", durationMs: 1000 }], [{ name: "X", durationMs: 1000 }, { name: "Y", durationMs: 1000 }, { name: "C", durationMs: 1000 }]),
    null,
  );
});
