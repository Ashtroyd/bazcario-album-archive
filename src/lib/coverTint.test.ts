import assert from "node:assert/strict";
import test from "node:test";
import { chromaHue, coverTint } from "./coverTint";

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
