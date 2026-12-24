import assert from "node:assert/strict";
import test from "node:test";
import { archiveFinder, listeningTime, listeningYear, monthRows, yearChoices } from "./listening";

const dec = new Date("2026-12-31T23:59:00Z");
const jan = new Date("2027-01-01T00:00:00Z");
const min = 60000;

test("the year shown is this one unless an earlier one is asked for", () => {
  assert.equal(listeningYear(undefined, dec), 2026);
  assert.equal(listeningYear(undefined, jan), 2027);
  assert.equal(listeningYear("2026", jan), 2026);
  for (const odd of ["2028", "all", "", "1999", "2026.5", ["2026", "2025"]]) assert.equal(listeningYear(odd, jan), 2027);
});

test("a new year is offered before anything has been played in it", () => {
  assert.deepEqual(yearChoices([2026], 2027, jan), [2027, 2026]);
  assert.deepEqual(yearChoices([], 2026, dec), [2026]);
  assert.deepEqual(yearChoices([2026], 2025, jan), [2027, 2026, 2025]);
});

test("time reads as minutes, then hours and minutes, then hours", () => {
  assert.equal(listeningTime(0), "0 min");
  assert.equal(listeningTime(20_000), "Under 1 min");
  assert.equal(listeningTime(48 * min), "48 min");
  assert.equal(listeningTime(59.6 * min), "1 hr");
  assert.equal(listeningTime(200 * min), "3 hr 20 min");
  assert.equal(listeningTime(600 * min), "10 hr");
  assert.equal(listeningTime(1234 * 60 * min), "1,234 hr");
});

test("months run from the first play to now, quiet ones included", () => {
  const rows = [{ month: 10, ms: 5 }, { month: 12, ms: 7 }];
  assert.deepEqual(monthRows(2026, rows, dec), [{ label: "Oct", ms: 5 }, { label: "Nov", ms: 0 }, { label: "Dec", ms: 7 }]);
  assert.deepEqual(monthRows(2026, [{ month: 11, ms: 5 }], jan).map((m) => m.label), ["Nov", "Dec"]);
  assert.deepEqual(monthRows(2026, [], dec), []);
});

test("a played album finds the archive's copy despite small differences in the name", () => {
  const find = archiveFinder([{ id: "a", title: "Glass Harbour", artist: "Mara Vance", cover_image_url: null }]);
  assert.equal(find("Glass Harbour (Deluxe)", "MARA VANCE")?.id, "a");
  assert.equal(find("Glass Harbour", "Someone Else"), null);
  assert.equal(find("Salt Letters", "Mara Vance"), null);
});
