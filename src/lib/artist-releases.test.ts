import assert from "node:assert/strict";
import test from "node:test";
import { normalizeReleaseDate, pauseSeconds } from "./artist-releases";

test("normalizeReleaseDate pads year and month precision dates", () => {
  assert.equal(normalizeReleaseDate("2024"), "2024-01-01");
  assert.equal(normalizeReleaseDate("2024-05"), "2024-05-01");
  assert.equal(normalizeReleaseDate("2024-05-17"), "2024-05-17");
});

test("pauseSeconds follows Retry-After within sensible bounds", () => {
  assert.equal(pauseSeconds(null), 2 * 60 * 60);
  assert.equal(pauseSeconds(30), 15 * 60);
  assert.equal(pauseSeconds(3 * 60 * 60), 3 * 60 * 60);
  assert.equal(pauseSeconds(7 * 24 * 60 * 60), 24 * 60 * 60);
});

import { freshReleases, planSources } from "./artist-releases";

test("confirmed artists use Apple Music; unreviewed and kept ones stay on Spotify", () => {
  const plan = planSources([
    { name: "Radiohead", source: "apple", apple_artist_id: "657515", spotify_artist_id: "4Z8W4fKeB5YxbusRsdQVPb" },
    { name: "Radiohead", source: "apple", apple_artist_id: "657515", spotify_artist_id: null },
    { name: "Radiohead", source: "spotify", apple_artist_id: null, spotify_artist_id: "4Z8W4fKeB5YxbusRsdQVPb" },
    { name: "Tiny Band", source: "spotify_kept", apple_artist_id: null, spotify_artist_id: "0000000000000000000001" },
    { name: "Broken", source: "apple", apple_artist_id: null, spotify_artist_id: "0000000000000000000002" },
  ]);
  assert.deepEqual([...plan.apple], [["657515", { name: "Radiohead", spotifyIds: ["4Z8W4fKeB5YxbusRsdQVPb"] }]]);
  assert.deepEqual([...plan.spotify.keys()], ["4Z8W4fKeB5YxbusRsdQVPb", "0000000000000000000001", "0000000000000000000002"]);
});

test("fresh releases skip known ids, the same title from the other source, and repeats", () => {
  const existing = [
    { artist_name: "Radiohead", title: "OK Computer", spotify_album_id: "sp1", apple_collection_id: null },
    { artist_name: "Radiohead", title: "Kid A", spotify_album_id: null, apple_collection_id: "11" },
  ];
  const candidates = [
    { id: "10", artistName: "Radiohead", title: "OK Computer (Deluxe Edition)" },
    { id: "11", artistName: "Radiohead", title: "Kid A Mnesia" },
    { id: "12", artistName: "radiohead", title: "A Moon Shaped Pool" },
    { id: "13", artistName: "Radiohead", title: "A Moon Shaped Pool" },
  ];
  assert.deepEqual(freshReleases(candidates, existing, "apple").map((c) => c.id), ["12"]);
  assert.deepEqual(
    freshReleases([{ id: "sp1", artistName: "Radiohead", title: "Other" }, { id: "sp2", artistName: "Radiohead", title: "Kid A" }], existing, "spotify"),
    [],
  );
});
