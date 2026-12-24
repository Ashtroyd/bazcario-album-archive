import test from "node:test";
import assert from "node:assert/strict";
import { matchTracks, sameAlbumName } from "./albumMatch";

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
