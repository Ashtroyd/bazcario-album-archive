import assert from "node:assert/strict";
import test from "node:test";
import type { Pairing } from "./rate-together";
import { failureText, leaveQuestion, pairRow, pairRows, updateText, waitingText } from "./rate-together-text";

const pairing = (over: Partial<Pairing> = {}): Pairing => ({
  id: "p", album: { id: "a", title: "T", artist: "A", cover: null }, friend: { id: "f", name: "Priya", avatar: null }, isFriend: true,
  invitedByMe: true, status: "scoring", leftBy: null, friendIsPrivate: false, friendFinished: false, iFinished: false, hidden: true,
  alreadyScored: false, at: "2026-01-02T00:00:00Z", newsAt: null, ...over,
});
const says = (over: Partial<Pairing>) => {
  const { before, after, second, href } = updateText(pairing(over));
  return [`${before} T ${after}`.trim(), second, href];
};

test("Updates says what happened, from either side", () => {
  const hidden = "Scores stay hidden until you both finish";
  assert.deepEqual(says({ status: "pending" }), ["You invited Priya to rate T together", "Waiting for an answer", "/album/a"]);
  assert.deepEqual(says({}), ["Priya accepted your invite to rate T together", hidden, "/album/a"]);
  assert.deepEqual(says({ invitedByMe: false }), ["You’re rating T with Priya", hidden, "/album/a"]);
  assert.deepEqual(says({ status: "declined" }), ["Priya declined your invite to rate T together", null, "/album/a"]);
  assert.deepEqual(says({ iFinished: true }), ["You finished T", "Priya is still scoring", "/album/a"]);
  assert.deepEqual(says({ friendFinished: true }), ["Priya finished T", "Finish yours to see both sets of scores", "/album/a"]);
  assert.deepEqual(says({ status: "revealed", hidden: false }), ["Scores revealed for T", "You and Priya have both finished", "/album/a/compare/f"]);
});

test("after leaving, the row opens Compare only once the scores are earned", () => {
  assert.deepEqual(says({ status: "left", leftBy: "me" }), ["You stopped rating T with Priya", "Finish the album to see their scores", "/album/a"]);
  assert.deepEqual(says({ status: "left", leftBy: "them", hidden: false }), ["Priya stopped rating T with you", "You can see their scores", "/album/a/compare/f"]);
  assert.equal(says({ status: "left", leftBy: null })[1], null);
});

test("a Private friend's row says only that, and never opens Compare", () => {
  assert.deepEqual(says({ status: "private", friendIsPrivate: true, friendFinished: null, hidden: false }), ["You’re rating T with Priya", "Private", "/album/a"]);
  assert.deepEqual(says({ status: "left", leftBy: "me", hidden: false, friendIsPrivate: true }).slice(1), ["Private", "/album/a"]);
});

test("leaving explains who will see what", () => {
  const start = "Stop rating this album with Priya? You can’t start again. ";
  assert.equal(leaveQuestion(pairing(), "Priya"), `${start}You’ll each need to score every track to see the other’s scores.`);
  assert.equal(leaveQuestion(pairing({ iFinished: true }), "Priya"), `${start}You’ll see Priya’s scores now. Priya will see yours after scoring every track.`);
  assert.equal(leaveQuestion(pairing({ friendFinished: true }), "Priya"), `${start}Priya will see your scores now. You’ll see Priya’s after scoring every track.`);
});

test("failures are worded for what was tried", () => {
  assert.equal(failureText("invite", "limit", "Priya"), "You can send 10 invites a day. This one wasn’t sent.");
  assert.equal(failureText("accept", "friend_is_private", "Priya"), "Priya’s ratings are private, so this can’t start.");
  for (const action of ["accept", "decline"] as const) assert.equal(failureText(action, "changed", "Priya"), "This invite has ended.");
  assert.equal(failureText("cancel", "changed", "Priya"), "This invite has already been answered.");
  assert.equal(failureText("leave", "changed", "Priya"), null);
  assert.equal(failureText("leave", "other", "Priya"), "You haven’t left. Check your connection and try again.");
  for (const reason of ["changed", "declined", "they_invited_you", "you_are_private"] as const) assert.equal(failureText("invite", reason, "Priya"), null);
});

test("the album page shows invites, active, waiting, then ended, and nothing for the rest", () => {
  const list = [
    pairing({ id: "revealed", status: "revealed", hidden: false }), pairing({ id: "ended", status: "left" }),
    pairing({ id: "earned", status: "left", hidden: false }), pairing({ id: "declined", status: "declined", hidden: false }),
    pairing({ id: "waiting", status: "pending", hidden: false }), pairing({ id: "active" }),
    pairing({ id: "invite", status: "pending", hidden: false, invitedByMe: false }), pairing({ id: "private", status: "private", hidden: false }),
  ];
  assert.deepEqual(pairRows(list).map((p) => p.id), ["invite", "active", "private", "waiting", "ended"]);
});

test("a row on the album page never says more than the state", () => {
  const status = (over: Partial<Pairing>) => pairRow(pairing(over)).status;
  assert.equal(status({}), "Priya is still scoring");
  assert.equal(status({ friendFinished: true }), "Priya has finished");
  assert.equal(status({ iFinished: true }), "You’ve finished. Priya is still scoring.");
  assert.deepEqual(pairRow(pairing({ status: "private", friendFinished: null, friendIsPrivate: true })), { line: "Rating with Priya", status: "Private", actions: [] });
  assert.deepEqual(pairRow(pairing({ status: "left" })), { line: "Priya", status: "Hidden until you finish", actions: [] });
});

test("finishing first says who is still scoring only once the server has the last score", () => {
  const theo = { id: "t", name: "Theo", avatar: null };
  assert.equal(waitingText([]), null);
  assert.equal(waitingText([pairing({ friendFinished: true })]), "Scores stay hidden until you both finish.");
  assert.equal(waitingText([pairing({ iFinished: true })]), "Priya is still scoring. You’ll see each other’s scores when you’ve both finished.");
  assert.equal(waitingText([pairing({ iFinished: true }), pairing({ iFinished: true, friend: theo })]), "Priya and Theo are still scoring. You’ll see each other’s scores once you’ve both finished.");
});
