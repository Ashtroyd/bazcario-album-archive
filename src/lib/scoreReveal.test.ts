import assert from "node:assert/strict";
import test from "node:test";
import { friendsRevealed } from "./scoreReveal";

test("friends' scores wait for your own", () => {
  assert.equal(friendsRevealed({ entered: null, stored: null, failed: false }), false);
  assert.equal(friendsRevealed({ entered: 8, stored: 8, failed: false }), true);
  assert.equal(friendsRevealed({ entered: 0, stored: 0, failed: false }), true);
});

test("a first score shows them while it saves, and hides them if the save fails", () => {
  assert.equal(friendsRevealed({ entered: 8, stored: null, failed: false }), true);
  assert.equal(friendsRevealed({ entered: 8, stored: null, failed: true }), false);
});

test("a failed change to a saved score keeps them", () => {
  assert.equal(friendsRevealed({ entered: 9, stored: 8, failed: true }), true);
  assert.equal(friendsRevealed({ entered: null, stored: 8, failed: true }), true);
});

test("clearing a score hides them", () => {
  assert.equal(friendsRevealed({ entered: null, stored: 8, failed: false }), false);
  assert.equal(friendsRevealed({ entered: null, stored: null, failed: false }), false);
});
