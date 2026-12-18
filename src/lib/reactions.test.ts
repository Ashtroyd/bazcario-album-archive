import assert from "node:assert/strict";
import test from "node:test";
import { isReaction, summarizeReactions } from "./reactions";

test("only the fixed emoji set counts", () => {
  assert.equal(isReaction("🔥"), true);
  assert.equal(isReaction("💩"), false);
});

test("summarizeReactions counts per target, marks mine, keeps emoji order", () => {
  const map = summarizeReactions(
    [
      { user_id: "b", target_type: "rating", target_id: "1", emoji: "😂" },
      { user_id: "a", target_type: "rating", target_id: "1", emoji: "🔥" },
      { user_id: "c", target_type: "rating", target_id: "1", emoji: "🔥" },
      { user_id: "a", target_type: "listen", target_id: "1", emoji: "❤️" },
      { user_id: "a", target_type: "rating", target_id: "1", emoji: "💩" },
    ],
    "a",
  );
  assert.deepEqual(map.get("rating:1"), [
    { emoji: "🔥", count: 2, mine: true },
    { emoji: "😂", count: 1, mine: false },
  ]);
  assert.deepEqual(map.get("listen:1"), [{ emoji: "❤️", count: 1, mine: true }]);
});
