import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { chromaHue, coverAccent, coverTint } from "./coverTint";

test("hues match known OKLCH values", () => {
  assert.equal(Math.round(chromaHue("#ff0000")!.hue), 29);
  assert.equal(Math.round(chromaHue("#0000ff")!.hue), 264);
  assert.ok(chromaHue("#808080")!.chroma < 0.001);
  assert.equal(chromaHue("red"), null);
});

test("grey, missing and broken palettes give a neutral page", () => {
  assert.equal(coverTint({ bg: "#1f1f1f", accent: "#c9c9c9" }).strength, 0);
  assert.equal(coverTint(null).strength, 0);
  assert.equal(coverTint({ bg: "url(x)", accent: "}" as string }).strength, 0);
});

test("a grey background falls through to the accent", () => {
  const tint = coverTint({ bg: "#111111", accent: "#1a2a8f" });
  assert.ok(tint.strength > 0.9 && tint.hue > 255 && tint.hue < 285);
});

test("yellow covers use their other colour when there is one", () => {
  assert.equal(coverTint({ bg: "#c9b400", accent: "#1f5f8b" }).hue, coverTint({ bg: "#1f5f8b" }).hue);
  assert.ok(coverTint({ bg: "#c9b400" }).strength > 0);
});

test("the dark accent is the cover's second colour, unless that is grey or missing", () => {
  assert.equal(coverAccent({ bg: "#0b2239", accent: "#f2a65a" })!.hue, Math.round(chromaHue("#f2a65a")!.hue));
  assert.equal(coverAccent({ bg: "#1f1f1f", accent: "#c9c9c9" }), null);
  assert.equal(coverAccent({ bg: "#ffffff", accent: "#ffffff" }), null);
  assert.equal(coverAccent({ bg: "#ffffff", accent: "}" as string }), null);
  assert.equal(coverAccent(null), null);
});

/** Relative luminance of an OKLCH colour, clipped to what a screen can show. */
function luminance(l: number, chroma: number, hue: number) {
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const [L, M, S] = [l + 0.3963377774 * a + 0.2158037573 * b, l - 0.1055613458 * a - 0.0638541728 * b, l - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3);
  const clip = (v: number) => Math.max(0, Math.min(1, v));
  return (
    0.2126 * clip(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S) +
    0.7152 * clip(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S) +
    0.0722 * clip(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S)
  );
}

test("the dark accent reads on the page, on a group and under a button's words, for any two colours", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const dark = css.slice(css.indexOf(':root[data-theme="dark"] body:has(.sleeve)'));
  const token = (name: string) => {
    const [, l, c] = dark.match(new RegExp(`--${name}: oklch\\(([\\d.]+) calc\\(([\\d.]+) `))!;
    return (hue: number, strength: number) => luminance(Number(l), Number(c) * strength, hue);
  };
  const [paper, surface, accent, onAccent] = ["paper", "surface", "accent", "on-accent"].map(token);
  const ratio = (x: number, y: number) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  for (const strength of [0, 0.5, 1])
    for (let hue = 0; hue < 360; hue += 5) {
      const words = accent(hue, strength);
      assert.ok(ratio(words, onAccent(hue, strength)) >= 4.5, `button, hue ${hue}`);
      for (const tint of [0, 1])
        for (let page = 0; page < 360; page += 30) {
          assert.ok(ratio(words, paper(page, tint)) >= 4.5, `page ${page}, hue ${hue}`);
          assert.ok(ratio(words, surface(page, tint)) >= 4.5, `group ${page}, hue ${hue}`);
        }
    }
});
