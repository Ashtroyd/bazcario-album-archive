import assert from "node:assert/strict";
import test from "node:test";
import { browseLibrary, parseQuery, type LibraryAlbum } from "./library";

const scored = (scores: (number | null)[]) => scores.map((score, i) => ({ id: `${i}`, name: `Track ${i + 1}`, score, friends: null }));
const album = (id: string, extra: Partial<LibraryAlbum> = {}): LibraryAlbum => ({
  id, title: id, artist: "Artist", year: 2020, genre: null, cover: null, hue: 0, tint: 0,
  addedAt: "2026-01-01", tracks: scored([8, 8]), mine: { score: 8, at: "2026-01-01" }, friends: null, apart: null, ...extra,
});
const show = (albums: LibraryAlbum[], params = "") => browseLibrary(albums, parseQuery(new URLSearchParams(params))).map((a) => a.id);

test("unknown choices in the address fall back to the defaults", () => {
  assert.deepEqual(parseQuery(new URLSearchParams("scope=x&sort=y&rating=mine")), { scope: "mine", sort: "recent", status: "any", q: "", genre: "", year: "" });
});

test("each tab shows its own albums", () => {
  const list = [album("a"), album("b", { mine: null, tracks: scored([null]), friends: { score: 7, who: "Jo", finished: true, at: "2026-01-01" } }), album("c", { mine: null, tracks: scored([null]) })];
  assert.deepEqual(show(list), ["a"]);
  assert.deepEqual(show(list, "scope=friends"), ["b"]);
  assert.deepEqual(show(list, "scope=all"), ["a", "b", "c"]);
});

test("an album in progress never outranks a finished one", () => {
  const list = [album("draft", { tracks: scored([10, null]), mine: { score: 10, at: "2026-01-01" } }), album("low", { mine: { score: 5, at: "2026-01-01" } }), album("high")];
  assert.deepEqual(show(list, "sort=score"), ["high", "low", "draft"]);
});

test("albums without a value sort last", () => {
  const list = [album("none", { year: null }), album("grey", { apart: 1, year: 1990 }), album("blue", { apart: 3, hue: 250, tint: 1 }), album("red", { hue: 20, tint: 1, year: 2021 })];
  assert.deepEqual(show(list, "sort=split").slice(0, 2), ["blue", "grey"]);
  assert.deepEqual(show(list, "sort=colour"), ["red", "blue", "grey", "none"]);
  assert.deepEqual(show(list, "sort=year"), ["red", "blue", "grey", "none"]);
});

test("search ignores case, accents and word order", () => {
  const list = [album("Homogenic", { artist: "Björk" }), album("Debut", { artist: "Someone" })];
  assert.deepEqual(show(list, "q=BJORK homo"), ["Homogenic"]);
});

test("status filters", () => {
  const list = [album("done"), album("part", { tracks: scored([8, null]) }), album("new", { tracks: scored([null, null]), mine: null })];
  assert.deepEqual(show(list, "scope=all&rating=finished"), ["done"]);
  assert.deepEqual(show(list, "scope=all&rating=started"), ["part"]);
  assert.deepEqual(show(list, "scope=all&rating=unscored"), ["new"]);
});
