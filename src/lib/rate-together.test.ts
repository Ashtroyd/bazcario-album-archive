import assert from "node:assert/strict";
import test from "node:test";
import {
  commentCoveredByPairing, countUnreadPairings, hiddenText, rateTogetherReason, ratingCoveredByPairing,
  toInviteFriends, toPairing, toPairingItems, type PairingRow,
} from "./rate-together";

const row = (over: Partial<PairingRow> = {}): PairingRow => ({
  id: "p", album_id: "a", album_title: "T", album_artist: "A", album_cover: null, other_id: "f", other_name: "Fay", other_avatar: null,
  is_friend: true, i_invited: true, status: "scoring", left_by: null, other_private: false, other_finished: false, my_finished: false,
  hidden: true, already_scored: null, changed_at: "2026-01-02T00:00:00Z", news_at: null, ...over,
});
const pairing = (over: Partial<PairingRow> = {}) => toPairing(row(over));
const seen = Date.parse("2026-01-02T00:00:00Z");

test("a row becomes a pairing, and unknowns are false rather than missing", () => {
  const p = pairing({ status: "private", hidden: null, other_name: " ", other_finished: null });
  assert.deepEqual([p.hidden, p.alreadyScored, p.friend.name, p.friendFinished], [false, false, "Someone", null]);
});

test("unread only for news since the last visit, once per pairing, and never from people who aren't friends", () => {
  const list = [
    pairing({ id: "mine", changed_at: "2026-01-05T00:00:00Z" }),
    pairing({ id: "new", changed_at: "2026-01-03T00:00:00Z", news_at: "2026-01-03T00:00:00Z" }),
    pairing({ id: "same", news_at: "2026-01-02T00:00:00Z" }),
    pairing({ id: "gone", is_friend: false, news_at: "2026-01-03T00:00:00Z" }),
  ];
  assert.deepEqual(toPairingItems(list, seen).map((p) => [p.id, p.unread]), [["mine", false], ["new", true], ["same", false]]);
  assert.equal(countUnreadPairings(list, seen), 1);
});

test("the pairing's row replaces score updates for that friend and album, once accepted", () => {
  for (const status of ["scoring", "revealed", "left", "private"] as const) assert.equal(ratingCoveredByPairing([pairing({ status })], "f", "a"), true);
  for (const status of ["pending", "declined"] as const) assert.equal(ratingCoveredByPairing([pairing({ status })], "f", "a"), false);
  assert.equal(ratingCoveredByPairing([pairing()], "f", "other"), false);
  assert.equal(ratingCoveredByPairing([pairing()], "other", "a"), false);
});

test("comments written before the reveal aren't separate news; later ones are", () => {
  const revealed = [pairing({ status: "revealed", hidden: false })];
  assert.equal(commentCoveredByPairing(revealed, "f", "a", "2026-01-01T00:00:00Z"), true);
  assert.equal(commentCoveredByPairing(revealed, "f", "a", "2026-01-03T00:00:00Z"), false);
  assert.equal(commentCoveredByPairing(revealed, "other", "a", "2026-01-01T00:00:00Z"), false);
  assert.equal(commentCoveredByPairing([pairing({ status: "pending" })], "f", "a", "2026-01-01T00:00:00Z"), false);
});

test("hidden wording", () => {
  assert.equal(hiddenText(pairing()), "Hidden until you both finish");
  assert.equal(hiddenText(pairing({ status: "left" })), "Hidden until you finish");
  assert.equal(hiddenText(pairing({ status: "left", other_private: true })), "Private");
  assert.equal(hiddenText(pairing({ status: "private", hidden: null, other_private: true })), "Private");
  assert.equal(hiddenText(pairing({ status: "pending", hidden: false, other_private: true })), null);
  assert.equal(hiddenText(pairing({ status: "revealed", hidden: false })), null);
  assert.equal(hiddenText(null), null);
});

test("each friend gets one state, A to Z", () => {
  const person = (id: string, visibility = "friends") => ({ id, display_name: id, avatar_url: null, visibility });
  const me = person("me");
  const rows = ["z-free", "b-invited", "c-invited-me", "d-scoring", "e-declined", "f-private", "g-done"].map((id) => ({
    user_id: "me", requester: me, recipient: person(id, id === "f-private" ? "private" : "friends"),
  }));
  const with_ = (other_id: string, over: Partial<PairingRow>) => pairing({ id: other_id, other_id, hidden: false, ...over });
  const pairings = [
    with_("b-invited", { status: "pending" }), with_("c-invited-me", { status: "pending", i_invited: false }),
    with_("d-scoring", {}), with_("e-declined", { status: "declined" }), with_("f-private", { status: "private" }),
  ];
  const tracks = [{ scores: [{ user_id: "me" }, { user_id: "g-done" }] }, { scores: [{ user_id: "me" }, { user_id: "g-done" }] }];
  assert.deepEqual(toInviteFriends([...rows, rows[0]], "me", pairings, tracks).map((f) => [f.id, f.state.kind]), [
    ["b-invited", "invited"], ["c-invited-me", "invited_you"], ["d-scoring", "scoring"], ["e-declined", "declined"],
    ["f-private", "private"], ["g-done", "both_finished"], ["z-free", "available"],
  ]);
  const nobody = toInviteFriends(rows, "me", [], []);
  assert.ok(nobody.every((f) => !f.alreadyScored && f.state.kind !== "both_finished"));
});

test("database codes become a reason, and an unknown error says nothing about itself", () => {
  for (const message of ["signed_out", "not_friends", "you_are_private", "friend_is_private", "no_album", "no_tracks", "both_finished", "declined", "they_invited_you"]) {
    assert.equal(rateTogetherReason({ message }), message);
  }
  assert.equal(rateTogetherReason({ message: "daily_limit" }), "limit");
  assert.equal(rateTogetherReason({ message: "no_invite" }), "changed");
  assert.equal(rateTogetherReason({ message: "already_paired" }), "changed");
  assert.equal(rateTogetherReason({ message: "duplicate key" }), "other");
});
