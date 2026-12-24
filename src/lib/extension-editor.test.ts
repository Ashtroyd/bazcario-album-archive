import assert from "node:assert/strict";
import test from "node:test";
import { createEditor, SCORE_FIRST, type Changes, type SaveOutcome, type Values } from "../../spicetify-extension/src/editor";

const five: Values = { rating: 5, replayValue: "Low", notes: "old" };
const blank: Values = { rating: null, replayValue: null, notes: "" };
const tick = () => new Promise((resolve) => setTimeout(resolve));

/** An editor whose saves are answered by hand, in the order they were sent. */
function setup(values: Values) {
  const sent: Changes[] = [];
  const waiting: ((outcome: SaveOutcome<string>) => void)[] = [];
  const unseen: string[] = [];
  const editor = createEditor<string>({
    values,
    data: "first",
    send: (changes) => {
      sent.push(changes);
      return new Promise((resolve) => waiting.push(resolve));
    },
    onUnseenFailure: (message) => unseen.push(message),
  });
  const answer = async (outcome: SaveOutcome<string>) => {
    waiting.shift()!(outcome);
    await tick();
  };
  return {
    editor,
    sent,
    unseen,
    saved: (now: Values) => answer({ kind: "saved", values: now, data: "saved" }),
    failed: () => answer({ kind: "failed", message: "Offline" }),
    gone: () => answer({ kind: "cleared", message: "Cleared" }),
    shows: () => ({ rating: editor.getState().rating, replayValue: editor.getState().replayValue, notes: editor.getState().notes }),
  };
}

test("leaving a field as it was sends nothing", () => {
  const { editor, sent } = setup(five);
  editor.commit();
  editor.edit({ rating: "5.00", notes: "old " });
  editor.commit();
  editor.leave();
  assert.deepEqual(sent, []);
});

test("only the changed field is sent, and the rest shows what the server had", async () => {
  const { editor, sent, saved, shows } = setup(five);
  editor.edit({ replayValue: "High" });
  editor.commit();
  assert.deepEqual(sent, [{ replayValue: "High" }]);
  await saved({ rating: 9, replayValue: "High", notes: "from phone" });
  assert.deepEqual(shows(), { rating: "9", replayValue: "High", notes: "from phone" });
});

test("saves go one at a time, and an edit made meanwhile stays and goes next", async () => {
  const { editor, sent, saved, shows } = setup(five);
  editor.edit({ rating: "6" });
  editor.commit();
  editor.edit({ rating: "7" });
  editor.commit();
  editor.edit({ notes: "typing" });
  assert.deepEqual(sent, [{ rating: 6 }]);
  await saved({ ...five, rating: 6 });
  assert.deepEqual(sent, [{ rating: 6 }, { rating: 7 }]);
  await saved({ ...five, rating: 7 });
  assert.deepEqual(shows(), { rating: "7", replayValue: "Low", notes: "typing" });
});

test("going back to the first score while another is on its way still sends it", async () => {
  const { editor, sent, saved } = setup(five);
  editor.edit({ rating: "6" });
  editor.commit();
  editor.edit({ rating: "5" });
  editor.commit();
  await saved({ ...five, rating: 6 });
  assert.deepEqual(sent, [{ rating: 6 }, { rating: 5 }]);
});

test("a failed save keeps the edit, and the next save sends it too", async () => {
  const { editor, sent, failed, shows } = setup(five);
  editor.subscribe(() => {});
  editor.edit({ rating: "6" });
  editor.commit();
  await failed();
  assert.equal(shows().rating, "6");
  assert.deepEqual([editor.getState().message, editor.getState().retry], ["Offline", true]);
  editor.edit({ notes: "new" });
  editor.commit();
  assert.deepEqual(sent[1], { rating: 6, notes: "new" });
});

test("after a failed save, leaving a field untouched sends nothing until it's asked for", async () => {
  const { editor, sent, failed } = setup(five);
  editor.subscribe(() => {});
  editor.edit({ rating: "6" });
  editor.commit();
  await failed();
  editor.commit();
  editor.leave();
  assert.equal(sent.length, 1);
  editor.retry();
  assert.deepEqual(sent[1], { rating: 6 });
});

test("a failure after the panel has gone says so", async () => {
  const { editor, unseen, failed } = setup(five);
  editor.edit({ notes: "typed" });
  editor.leave();
  await failed();
  assert.deepEqual(unseen, ["Offline"]);
});

test("scoring again after a clear that failed doesn't bring the old note back", async () => {
  const { editor, sent, failed, shows } = setup(five);
  editor.edit({ rating: "" });
  editor.commit();
  assert.deepEqual(sent, [{ rating: null }]);
  assert.deepEqual(shows(), { rating: "", replayValue: null, notes: "" });
  await failed();
  editor.edit({ rating: "8" });
  editor.commit();
  assert.deepEqual(sent[1], { rating: 8, replayValue: null, notes: "" });
});

test("a note without a score waits for one", () => {
  const { editor, sent, shows } = setup(blank);
  editor.edit({ notes: "lovely" });
  editor.commit();
  editor.edit({ replayValue: "High" });
  editor.commit();
  assert.deepEqual(sent, []);
  assert.equal(editor.getState().message, SCORE_FIRST);
  assert.deepEqual(shows(), { rating: "", replayValue: "High", notes: "lovely" });
  editor.edit({ rating: "8" });
  editor.commit();
  assert.deepEqual(sent, [{ rating: 8, replayValue: "High", notes: "lovely" }]);
});

test("a score cleared elsewhere shows blank and its note isn't sent again", async () => {
  const { editor, sent, gone, shows } = setup(five);
  editor.edit({ notes: "new" });
  editor.commit();
  await gone();
  assert.deepEqual(shows(), { rating: "", replayValue: null, notes: "" });
  assert.equal(editor.getState().message, "Cleared");
  editor.commit();
  assert.equal(sent.length, 1);
});

test("a new score made meanwhile takes the note along after all", async () => {
  const { editor, sent, gone } = setup(five);
  editor.edit({ notes: "new" });
  editor.commit();
  editor.edit({ rating: "8" });
  editor.commit();
  await gone();
  assert.deepEqual(sent[1], { rating: 8, notes: "new" });
});

test("fresh data comes in under an unsent edit, unless it was read before a save", async () => {
  const { editor, saved, shows } = setup(five);
  editor.edit({ notes: "typing" });
  const early = editor.version();
  editor.refresh({ rating: 9, replayValue: "High", notes: "phone" }, "fresh", early);
  assert.deepEqual(shows(), { rating: "9", replayValue: "High", notes: "typing" });
  editor.commit();
  await saved({ rating: 9, replayValue: "High", notes: "typing" });
  editor.refresh(five, "late", early);
  assert.deepEqual(shows(), { rating: "9", replayValue: "High", notes: "typing" });
});

test("a score that isn't from 0 to 10 stays on screen and isn't sent", () => {
  const { editor, sent, shows } = setup(five);
  editor.edit({ rating: "11" });
  editor.commit();
  assert.deepEqual(sent, []);
  assert.equal(shows().rating, "11");
  assert.equal(editor.getState().message, "Use a score from 0 to 10.");
});

test("when the song changes, a typed note goes but an emptied score box clears nothing", () => {
  const { editor, sent } = setup(five);
  editor.edit({ rating: "", notes: "typed" });
  editor.leave();
  assert.deepEqual(sent, [{ notes: "typed" }]);
});
