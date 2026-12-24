import assert from "node:assert/strict";
import test from "node:test";
import { albumCountLine, artistParam, artistSummary, byNewest, notInArchive, sameArtist, scoredBy, topTracks } from "./artist";
import { artistHref } from "./artist-link";
import type { LibraryAlbum } from "./library";

const album = (id: string, scores: (number | null)[], mine: number | null, extra: Partial<LibraryAlbum> = {}): LibraryAlbum => ({
  id, title: id, artist: "A", year: 2020, genre: null, cover: null, hue: 0, tint: 0, addedAt: "2026-01-01",
  tracks: scores.map((score, i) => ({ id: `${id}${i}`, name: `${id} ${i}`, score, friends: null })),
  mine: mine == null ? null : { score: mine, at: "2026-01-01" }, friends: null, apart: null, ...extra,
});

test("links survive awkward names, and Various Artists has none", () => {
  for (const name of ["AC/DC", ".", "100%", "Simon & Garfunkel", "!!!", "a+b", "椎名林檎"])
    assert.equal(new URL(artistHref(name)!, "https://x.test").searchParams.get("name"), name);
  assert.deepEqual(["Various Artists", " various ", "", "  "].map(artistHref), [null, null, null, null]);
  assert.ok(artistHref("Various Cruelties"));
});

test("the name in the address can be missing or repeated", () => {
  assert.deepEqual([undefined, "", [], ["A", "B"], " A "].map(artistParam), ["", "", "", "A", "A"]);
});

test("spellings match on the whole name", () => {
  assert.ok(sameArtist("bjork")("Björk"));
  assert.ok(sameArtist("Meridians")("The Meridians"));
  assert.ok(sameArtist("AC/DC")("ac dc"));
  assert.ok(!sameArtist("Wren")("Wren & Hollis"));
});

test("names made of symbols match only themselves, and nothing matches nothing", () => {
  assert.ok(sameArtist("!!!")(" !!! "));
  assert.ok(!sameArtist("!!!")("???"));
  assert.ok(!sameArtist("")(""));
});

test("your average uses finished albums only, one vote each, and 0 counts", () => {
  const all = [album("a", [10, 10, 10], 10), album("b", [0], 0), album("c", [9, null], 9), album("d", [null], null), album("e", [], null)];
  assert.deepEqual(artistSummary(all), { albums: 5, finished: 2, tracks: 7, tracksScored: 5, average: 5 });
  assert.equal(artistSummary([all[2]]).average, null);
  assert.equal(artistSummary([all[1]]).average, 0);
});

test("the line under the name handles 0, 1 and many", () => {
  assert.equal(albumCountLine({ albums: 0, finished: 0 }), "No albums here yet");
  assert.equal(albumCountLine({ albums: 1, finished: 0 }), "1 album, none finished by you");
  assert.equal(albumCountLine({ albums: 4, finished: 3 }), "4 albums, 3 finished by you");
});

test("newest first, no year last, then title", () => {
  const list = [{ year: null, title: "A" }, { year: 2020, title: "C" }, { year: 2024, title: "D" }, { year: 2020, title: "B" }, { year: null, title: "0" }];
  assert.deepEqual(list.sort(byNewest).map((a) => a.title), ["D", "B", "C", "0", "A"]);
});

test("top tracks need 3 scores; ties go to the newer album, then running order", () => {
  assert.deepEqual(topTracks([album("a", [9, 8, null], 8.5)]), []);
  const top = topTracks([album("new", [7, 9, 9], 8), album("old", [9, 10, 1], 7)]);
  assert.deepEqual(top.map((t) => t.id), ["old1", "new1", "new2", "old0", "new0"]);
});

test("friends are named, never scored", () => {
  assert.equal(scoredBy([]), null);
  assert.equal(scoredBy(["Maya Lund"]), "Scored by Maya");
  assert.equal(scoredBy(["Tom Reed", "Maya Lund"]), "Scored by Maya and Tom");
  assert.equal(scoredBy(["Tom", "Maya", null, "Zed"]), "Scored by Maya and 3 others");
  assert.equal(scoredBy([null]), "Scored by a friend");
  assert.equal(scoredBy([null, null]), "Scored by 2 friends");
});

test("releases already in the archive are left out, whatever the edition", () => {
  const titles = (list: string[], have: string[]) => notInArchive(list.map((title) => ({ title })), have).map((r) => r.title);
  assert.deepEqual(titles(["Salt Letters (Deluxe)", "Breakwater", "breakwater"], ["Salt Letters"]), ["Breakwater"]);
  assert.deepEqual(titles(["+", "="], ["+"]), ["="]);
});
