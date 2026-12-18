import assert from "node:assert/strict";
import test from "node:test";
import { matchArtist, normName, parseArtists, parseReleases, parseSong, releaseKey, sameSong } from "./appleMusic";

const artist = (artistId: number, artistName: string, extra = {}) => ({
  wrapperType: "artist", artistType: "Artist", artistId, artistName, primaryGenreName: "Alternative",
  artistLinkUrl: `https://music.apple.com/us/artist/x/${artistId}?uo=4`, ...extra,
});

test("artist results keep numeric ids and only Apple Music links", () => {
  const out = parseArtists({ results: [artist(657515, "Radiohead"), artist(1, "Bad Link", { artistLinkUrl: "https://evil.example/x" }), { wrapperType: "artist", artistId: "x1", artistName: "No id" }] });
  assert.deepEqual(out, [
    { id: "657515", name: "Radiohead", genre: "Alternative", url: "https://music.apple.com/us/artist/x/657515" },
    { id: "1", name: "Bad Link", genre: "Alternative", url: null },
  ]);
});

test("one exact name is a match; several or none exact need a choice; nothing is not found", () => {
  const a = parseArtists({ results: [artist(1, "Radiohead"), artist(2, "Radiohead Tribute Band")] });
  assert.equal(matchArtist("radiohead", a).status, "matched");
  assert.deepEqual(matchArtist("radiohead", a).candidates.map((c) => c.id), ["1"]);

  const twins = parseArtists({ results: [artist(3, "Nirvana"), artist(4, "Nirvana"), artist(5, "Nirvana UK")] });
  assert.deepEqual(matchArtist("Nirvana", twins), { status: "unsure", candidates: twins.slice(0, 2) });

  const near = parseArtists({ results: [artist(6, "Beyoncé Knowles"), artist(7, "B"), artist(8, "C"), artist(9, "D")] });
  assert.deepEqual(matchArtist("Beyonce", near).candidates.map((c) => c.id), ["6", "7", "8"]);
  assert.equal(matchArtist("Beyonce", near).status, "unsure");

  assert.deepEqual(matchArtist("Nobody", []), { status: "not_found", candidates: [] });
});

test("names compare without accents, punctuation, ampersands or a leading 'The'", () => {
  assert.equal(normName("Beyoncé"), normName("BEYONCE"));
  assert.equal(normName("Simon & Garfunkel"), normName("Simon and Garfunkel"));
  assert.equal(normName("The 1975"), normName("1975"));
  assert.equal(normName("방탄소년단"), "방탄소년단");
});

test("releases get a clean title, a type from the suffix and a plain date", () => {
  const out = parseReleases({ results: [
    artist(657515, "Radiohead"),
    { wrapperType: "collection", collectionId: 11, artistId: 657515, artistName: "Radiohead", collectionName: "Hail to the Thief (Deluxe Edition)", releaseDate: "2003-06-09T07:00:00Z", artworkUrl100: "https://is1-ssl.mzstatic.com/image/thumb/a/100x100bb.jpg" },
    { wrapperType: "collection", collectionId: 12, artistId: 657515, artistName: "Radiohead", collectionName: "Daydreaming - Single", releaseDate: "2016-05-06T07:00:00Z" },
    { wrapperType: "collection", collectionId: 13, artistId: 657515, artistName: "Radiohead", collectionName: "My Iron Lung - EP" },
    { wrapperType: "collection", collectionId: "bad", artistId: 657515, collectionName: "Skip" },
  ] });
  assert.deepEqual(out.map((r) => [r.id, r.title, r.type, r.releaseDate]), [
    ["11", "Hail to the Thief", "album", "2003-06-09"],
    ["12", "Daydreaming", "single", "2016-05-06"],
    ["13", "My Iron Lung", "ep", null],
  ]);
  assert.equal(out[0].coverUrl, "https://is1-ssl.mzstatic.com/image/thumb/a/600x600bb.jpg");
});

test("songs need a numeric track id and keep only Apple Music links", () => {
  const song = parseSong({ wrapperType: "track", kind: "song", trackId: 1097862703, trackName: "Airbag", artistName: "Radiohead", collectionName: "OK Computer", releaseDate: "1997-05-21T07:00:00Z", trackTimeMillis: 284000.4, trackViewUrl: "https://music.apple.com/us/album/airbag/1097861387?i=1097862703&uo=4" });
  assert.deepEqual(song, { id: "1097862703", title: "Airbag", artist: "Radiohead", albumTitle: "OK Computer", releaseDate: "1997-05-21", coverUrl: null, appleUrl: "https://music.apple.com/us/album/airbag/1097861387?i=1097862703&uo=4".split("?uo=")[0], durationMs: 284000 });
  assert.equal(parseSong({ wrapperType: "track", kind: "music-video", trackId: 1, trackName: "x", artistName: "y" }), null);
  assert.equal(parseSong({ wrapperType: "track", kind: "song", trackId: "abc", trackName: "x", artistName: "y" }), null);
  assert.equal(parseSong({ wrapperType: "track", kind: "song", trackId: 2, trackName: "x", artistName: "y", trackViewUrl: "javascript:alert(1)" })?.appleUrl, null);
});

test("release keys match the same release across sources and editions", () => {
  assert.equal(releaseKey("Radiohead", "OK Computer"), releaseKey("radiohead", "OK Computer (Deluxe Edition)"));
  assert.equal(releaseKey("Radiohead", "Daydreaming - Single"), releaseKey("Radiohead", "Daydreaming"));
  assert.notEqual(releaseKey("Radiohead", "Kid A"), releaseKey("Radiohead", "Amnesiac"));
});

test("sameSong ignores case, punctuation and edition suffixes", () => {
  assert.equal(sameSong({ title: "Blinding Lights", artist: "The Weeknd" }, { title: "blinding lights", artist: "Weeknd" }), true);
  assert.equal(sameSong({ title: "Song (Remastered)", artist: "A & B" }, { title: "Song", artist: "A and B" }), true);
  assert.equal(sameSong({ title: "Song", artist: "A" }, { title: "Song 2", artist: "A" }), false);
});
