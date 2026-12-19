import assert from "node:assert/strict";
import { test } from "node:test";
import { readUnsubscribeToken, unsubscribeToken } from "./email/tokens";
import { recapStats, yearRecapEmail, type RecapEmailData } from "./email/year-recap-email";

const USER = "11111111-1111-4111-8111-111111111111";

test("unsubscribe tokens round-trip and reject tampering or the wrong secret", () => {
  const t = unsubscribeToken(USER, "year_recap", "s3cret");
  assert.deepEqual(readUnsubscribeToken(t, "s3cret"), { userId: USER, kind: "year_recap" });
  assert.equal(readUnsubscribeToken(t, "other"), null);
  assert.equal(readUnsubscribeToken(t, ""), null);
  const forged = `${Buffer.from(`${USER}.weekly_digest`).toString("base64url")}.${t.split(".")[1]}`;
  assert.equal(readUnsubscribeToken(forged, "s3cret"), null);
  assert.equal(readUnsubscribeToken("garbage", "s3cret"), null);
});

const data: RecapEmailData = {
  year: 2026, albums: 19, tracksRated: 1, listens: 0, activeDays: 41, longestStreak: 4, average: 7.4567,
  top: [{ title: "Ants <From> Up & There", artist: "Black Country, New Road", score: 9.125 }, { title: "Blue", artist: "Joni Mitchell", score: 9 }],
  genre: "Art rock",
};

test("recap stats skip zeroes and pluralise", () => {
  assert.deepEqual(recapStats(data), [["19", "albums rated"], ["1", "track scored"], ["41", "active days"]]);
});

test("year-in-music email escapes titles, rounds scores and carries both links", () => {
  const mail = yearRecapEmail({ data, name: "Sam Smith", yearUrl: "https://x.test/recap/year?year=2026", unsubscribeUrl: "https://x.test/api/email/unsubscribe?t=abc" });
  assert.equal(mail.subject, "Your 2026 in music");
  assert.match(mail.html, /Ants &lt;From&gt; Up &amp; There/);
  assert.doesNotMatch(mail.html, /<From>/);
  assert.match(mail.html, />9\.13</);
  assert.match(mail.html, /Average score 7\.46/);
  assert.match(mail.html, /href="https:\/\/x\.test\/recap\/year\?year=2026"/);
  assert.match(mail.text, /^Hi Sam, here's your 2026 in the Album Archive\./);
  assert.match(mail.text, /1\. Ants <From> Up & There — Black Country, New Road \(9\.13\)/);
  assert.match(mail.text, /Stop year-in-music emails: https:\/\/x\.test\/api\/email\/unsubscribe\?t=abc$/);
  assert.equal(yearRecapEmail({ data, name: null, yearUrl: "u", unsubscribeUrl: "v", preview: true }).subject, "[Preview] Your 2026 in music");
});
