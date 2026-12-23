import assert from "node:assert/strict";
import test from "node:test";
import { cleanSendNote, isMissingFromDatabase, isUuid, sendFailure, sentAlbumState, toSendFriends, toSentItems, type SentRow } from "./album-sends";

const person = (id: string, name: string | null) => ({ id, display_name: name, avatar_url: null });
const album = (scored: (number | null)[], queue: "want" | "listening" | null = null): NonNullable<SentRow["album"]> => ({
  id: "a", title: "T", artist: "A", cover_image_url: null,
  queue: queue ? [{ status: queue }] : [],
  tracks: scored.map((rating) => ({ scores: rating == null ? [] : [{ rating }] })),
});

test("a note is trimmed, blank becomes none, and 200 characters is the limit", () => {
  assert.equal(cleanSendNote("  hi\nthere "), "hi\nthere");
  for (const blank of [undefined, null, "", " \n "]) assert.equal(cleanSendNote(blank), null);
  assert.equal(cleanSendNote(` ${"x".repeat(200)} `), "x".repeat(200));
  assert.equal(cleanSendNote("🔥".repeat(200)), "🔥".repeat(200));
  for (const bad of ["x".repeat(201), 5, {}]) assert.equal(cleanSendNote(bad), undefined);
  assert.equal(cleanSendNote("a\0b"), "ab");
});

test("only a whole uuid is accepted", () => {
  const id = "00000005-0000-4000-8000-000000000001";
  assert.equal(isUuid(id), true);
  for (const bad of [`${id}\n`, `${id},x`, "", null, [id]]) assert.equal(isUuid(bad), false);
});

test("database codes become a sentence and a reason, and the raw error never shows", () => {
  assert.deepEqual(sendFailure({ message: "not_friends" }), { reason: "not_friends", error: "Someone you picked is no longer a friend. Nothing was sent." });
  assert.deepEqual(sendFailure({ message: "daily_limit" }), { reason: "limit", error: "You can send 20 a day, and each friend counts as one. Nothing was sent." });
  for (const message of ["signed_out", "note_too_long", "no_album"]) assert.equal(sendFailure({ message }).reason, "other");
  assert.deepEqual(sendFailure({ message: "duplicate key in album_sends" }), { reason: "other", error: "Nothing was sent. Try again." });
  assert.equal(isMissingFromDatabase({ code: "PGRST205" }), true);
  assert.equal(isMissingFromDatabase({ code: "42501" }), false);
  assert.equal(isMissingFromDatabase(null), false);
});

test("friends are the other person, once each, A to Z", () => {
  const me = person("me", "Me");
  const rows = [
    { user_id: "me", requester: me, recipient: person("2", "zed") },
    { user_id: "1", requester: person("1", "Amy"), recipient: me },
    { user_id: "2", requester: person("2", "zed"), recipient: me },
    { user_id: "me", requester: me, recipient: person("3", null) },
    { user_id: "me", requester: me, recipient: null },
  ];
  assert.deepEqual(toSendFriends(rows, "me", new Set(["2"])).map((f) => [f.name, f.sent]), [["Amy", false], ["Someone", false], ["zed", true]]);
});

test("own state: finished, then scoring, then queued", () => {
  assert.deepEqual(sentAlbumState(album([8, 0], "want")), { kind: "rated" });
  assert.deepEqual(sentAlbumState(album([8, null, null], "listening")), { kind: "scoring", rated: 1, total: 3 });
  assert.deepEqual(sentAlbumState(album([null], "listening")), { kind: "queued", status: "listening" });
  assert.deepEqual(sentAlbumState(album([null])), { kind: "none" });
  assert.deepEqual(sentAlbumState(album([])), { kind: "none" });
});

test("items newer than the last visit are unread, and rows missing a person or album are dropped", () => {
  const row = (id: string, created_at: string): SentRow => ({ id, note: null, created_at, sender: person("s", "S"), album: album([null]) });
  const items = toSentItems([row("new", "2026-01-02T00:00:00Z"), row("old", "2026-01-01T00:00:00Z"), { ...row("x", "2026-01-02T00:00:00Z"), sender: null }], Date.parse("2026-01-01T12:00:00Z"));
  assert.deepEqual(items.map((i) => [i.id, i.unread]), [["new", true], ["old", false]]);
});
