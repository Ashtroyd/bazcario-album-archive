import assert from "node:assert/strict";
import test from "node:test";
import { nextReport } from "../../spicetify-extension/src/reporting";
import { buildListening, parseNowPlaying, spotifyCoverUrl } from "./now-playing";
import { getFriendsListening } from "./now-playing-data";

const NOW = Date.parse("2026-12-21T18:00:00Z");
const TRACK = "a".repeat(22);
const ALBUM = "b".repeat(22);
const HASH = "0123456789abcdef0123456789abcdef01234567";
const input = { spotifyTrackId: TRACK, spotifyAlbumId: ALBUM, trackName: " Song ", artistName: "Artist", albumName: "Album", imageUrl: `spotify:image:${HASH}`, remainingMs: 120_000 };

test("a report becomes a row that runs out a minute after the song", () => {
  assert.deepEqual(parseNowPlaying(input, NOW), {
    spotify_track_id: TRACK, spotify_album_id: ALBUM, track_name: "Song", artist_name: "Artist", album_name: "Album",
    cover_url: `https://i.scdn.co/image/${HASH}`, playing_until: "2026-12-21T18:03:00.000Z",
  });
  assert.equal(parseNowPlaying({ ...input, remainingMs: 9e12 }, NOW)?.playing_until, "2026-12-21T21:01:00.000Z", "capped at three hours");
  assert.equal(parseNowPlaying({ ...input, trackName: "x".repeat(500) }, NOW)?.track_name.length, 300);
});

test("bad reports are refused", () => {
  for (const bad of [null, "x", {}, { ...input, spotifyTrackId: "short" }, { ...input, spotifyAlbumId: 5 }, { ...input, trackName: "  " }, { ...input, remainingMs: -1 }, { ...input, remainingMs: "soon" }]) {
    assert.equal(parseNowPlaying(bad, NOW), null);
  }
});

test("only covers from known hosts are kept", () => {
  assert.equal(spotifyCoverUrl(`https://i.scdn.co/image/${HASH}`), `https://i.scdn.co/image/${HASH}`);
  for (const bad of ["https://evil.test/image/x", "javascript:alert(1)", "spotify:image:../../x", null, 4]) assert.equal(spotifyCoverUrl(bad), null);
});

const row = (user_id: string, until: string, album = ALBUM) => ({
  user_id, spotify_track_id: TRACK, spotify_album_id: album, track_name: "Song", artist_name: "Artist", album_name: "Album", cover_url: null, playing_until: until,
});
const person = (name: string, hidden = false) => ({ name, avatar: null, hidden });

test("playing now comes first, then newest; hidden, unknown and day-old listens are left out", () => {
  const out = buildListening(
    [row("old", "2026-12-20T17:00:00Z"), row("earlier", "2026-12-21T10:00:00Z"), row("recent", "2026-12-21T17:59:00Z"), row("now", "2026-12-21T18:02:00Z"), row("ghost", "2026-12-21T18:02:00Z"), row("stranger", "2026-12-21T18:02:00Z")],
    new Map([["old", person("O")], ["earlier", person("E")], ["recent", person("R")], ["now", person("N")], ["ghost", person("G", true)]]),
    new Map([[ALBUM, "archive-album"]]),
    NOW,
  );
  assert.deepEqual(out.map((o) => [o.userId, o.playing]), [["now", true], ["recent", false], ["earlier", false]]);
  assert.equal(out[0].albumId, "archive-album");
  assert.equal(out[0].spotifyUrl, `https://open.spotify.com/track/${TRACK}`);
});

test("a missing table reads as nobody listening", async () => {
  const query: Record<string, unknown> = {};
  for (const m of ["select", "gt", "order", "limit", "eq", "neq"]) query[m] = () => query;
  query.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: { message: "missing" } });
  assert.deepEqual(await getFriendsListening({ from: () => query }, "me"), []);
});

test("the extension reports a song once, then only when something changes", () => {
  const playing = { trackId: TRACK, playing: true, remainingMs: 200_000 };
  assert.equal(nextReport(null, playing, NOW), "playing");
  const last = { trackId: TRACK, endsAt: NOW + 200_000 };
  assert.equal(nextReport(last, { ...playing, remainingMs: 170_000 }, NOW + 30_000), null, "playing on");
  assert.equal(nextReport(last, { ...playing, remainingMs: 60_000 }, NOW + 30_000), "playing", "skipped ahead");
  assert.equal(nextReport(last, { ...playing, remainingMs: 195_000 }, NOW + 205_000), "playing", "on repeat");
  assert.equal(nextReport(last, { ...playing, trackId: ALBUM }, NOW), "playing", "next song");
  assert.equal(nextReport(last, { ...playing, playing: false }, NOW), "stopped", "paused");
  assert.equal(nextReport(last, { trackId: null, playing: true, remainingMs: 0 }, NOW), "stopped", "a podcast");
  assert.equal(nextReport(null, { ...playing, playing: false }, NOW), null, "nothing to say when Spotify opens paused");
});
