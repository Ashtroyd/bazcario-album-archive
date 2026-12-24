import assert from "node:assert/strict";
import test from "node:test";
import { alreadyHeld, forgetKept, getKept, keepAlbum, keptNotice, parseKept, subscribeKept, type KeptAlbum } from "./keptScores";

const album = (tracks: KeptAlbum["tracks"], title = "Blue"): KeptAlbum => ({ title, tracks });
const track = { name: "River", change: { rating: 7 }, after: 100, failed: true };

function withStorage(store: unknown) {
  (globalThis as { window?: unknown }).window = { sessionStorage: store };
}
function memoryStorage() {
  const store = {} as Record<string, unknown>;
  const hidden = (name: string, value: unknown) => Object.defineProperty(store, name, { value, enumerable: false });
  hidden("getItem", (key: string) => (store[key] as string) ?? null);
  hidden("setItem", (key: string, value: string) => void (store[key] = value));
  hidden("removeItem", (key: string) => void delete store[key]);
  return store;
}

test("what was stored comes back, and a save that was on its way counts as failed", () => {
  const undo = { action: { before: { rating: 5, replay: null, notes: "" }, after: { rating: 7, replay: null, notes: "" } }, fields: ["rating" as const] };
  const stored = { a: album({ t: { ...track, undo, failed: false } }) };
  assert.deepEqual(parseKept(JSON.stringify(stored)), { a: album({ t: { ...track, undo } }) });
});

test("junk is left out", () => {
  for (const junk of [null, "", "{", "3", "[]", '{"a":1}', '{"a":{"title":"x","tracks":{"t":{"name":"y","after":1,"change":{"rating":99}}}}}', '{"a":{"title":"x","tracks":{"t":{"name":"y","after":1,"change":{}}}}}'])
    assert.deepEqual(parseKept(junk), {}, String(junk));
  // Without its guard an undo isn't safe to send.
  assert.deepEqual(parseKept(JSON.stringify({ a: album({ t: { ...track, undo: { fields: ["rating"] } as never } }) })), {});
});

test("one person's changes are never another's, and signing out removes them", () => {
  const store = memoryStorage();
  withStorage(store);
  let calls = 0;
  const stop = subscribeKept(() => calls++);
  keepAlbum("ana", "a", album({ t: track }));
  assert.deepEqual(getKept("ben"), {});
  assert.equal(getKept("ana"), getKept("ana"));
  assert.equal(Object.keys(store).length, 1);
  forgetKept();
  assert.deepEqual(getKept("ana"), {});
  assert.deepEqual(Object.keys(store), []);
  assert.equal(calls, 2);
  stop();
});

test("an album with nothing left to save goes", () => {
  const store = memoryStorage();
  withStorage(store);
  keepAlbum("cat", "a", album({ t: track }));
  keepAlbum("cat", "a", album({}));
  assert.deepEqual(getKept("cat"), {});
  assert.deepEqual(Object.keys(store), []);
});

test("storage that throws still leaves the copy in memory", () => {
  const fail = () => { throw new Error("blocked"); };
  withStorage({ getItem: fail, setItem: fail, removeItem: fail });
  keepAlbum("dee", "a", album({ t: track }));
  assert.deepEqual(getKept("dee"), { a: album({ t: track }) });
  assert.doesNotThrow(forgetKept);
});

test("a change the server already holds is recognised", () => {
  const held = { rating: 7, replay: null, notes: "outro" };
  assert.ok(alreadyHeld(held, { rating: 7, notes: "outro " }));
  assert.ok(!alreadyHeld(held, { rating: 7, replay: "High" }));
  assert.ok(!alreadyHeld(held, { rating: null, replay: null, notes: "" }));
  assert.ok(alreadyHeld({ rating: null, replay: null, notes: "" }, { rating: null, replay: null, notes: "" }));
});

test("the message names the score, or one of them, and skips what is still on its way", () => {
  assert.equal(keptNotice([["a", album({ t: { ...track, failed: false } })]]), null);
  assert.deepEqual(keptNotice([["a", album({ t: track })]]), { albumId: "a", text: "Not saved: your score for River on Blue." });
  assert.equal(keptNotice([["a", album({ t: { ...track, change: { notes: "x" } } })]])?.text, "Not saved: your change to River on Blue.");
  assert.equal(keptNotice([["a", album({ t: track })], ["b", album({ u: { ...track, name: "Hyperballad" } }, "Post")]])?.text, "2 scores didn’t save, including River on Blue.");
});
