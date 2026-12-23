import assert from "node:assert/strict";
import { test } from "node:test";
import { albumColors, FILL } from "./albumColors";
import { contrast } from "./coverColors";

/** #rrggbb from hue (degrees), saturation and lightness (0 to 1). */
function hsl(h: number, s: number, l: number) {
  const channel = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

/** `--ivory` in globals.css laid over a solid grey. */
function fillOn(ground: string, alpha: number) {
  const over = [120, 120, 128].map((v, i) => Math.round(v * alpha + parseInt(ground.slice(1 + 2 * i, 3 + 2 * i), 16) * (1 - alpha)));
  return `#${over.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
/** The greys these colours sit on: page, group, and a grey fill on either. */
const LIGHT = ["#f2f2f7", "#ffffff", fillOn("#ffffff", 0.12), fillOn("#f2f2f7", 0.12)];
const DARK = ["#000000", "#1c1c1e", fillOn("#000000", 0.24), fillOn("#1c1c1e", 0.24)];

test("the grey that words are worked out for is the strongest one they sit on", () => {
  assert.equal(FILL.light, LIGHT[3]);
  assert.equal(FILL.dark, DARK[3]);
});

test("any two cover colours give readable words and visible bars in both themes", () => {
  const covers: string[] = [];
  for (let hue = 0; hue < 360; hue += 15) for (const [s, l] of [[1, 0.5], [0.4, 0.2], [0.5, 0.8]]) covers.push(hsl(hue, s, l));
  for (const bg of covers)
    for (const accent of covers) {
      const { light, dark } = albumColors({ bg, accent });
      const at = `${bg} with ${accent}`;
      for (const [theme, grounds] of [[light, LIGHT], [dark, DARK]] as const) {
        assert.ok(contrast(theme.on, theme.fill) >= 4.5, `button, ${at}`);
        for (const ground of grounds) assert.ok(contrast(theme.ink, ground) >= 4.5, `words on ${ground}, ${at}`);
        for (const ground of grounds.slice(0, 1)) {
          assert.ok(contrast(theme.bar, ground) >= 3, `bars, ${at}`);
          assert.ok(contrast(theme.best, ground) >= 3, `best track, ${at}`);
        }
      }
    }
});

test("words come from the second colour and bars from the first", () => {
  const blueRed = albumColors({ bg: "#1a2a8f", accent: "#c02030" });
  assert.equal(blueRed.light.fill, albumColors({ bg: "#c02030", accent: "#c02030" }).light.fill);
  assert.equal(blueRed.light.bar, albumColors({ bg: "#1a2a8f", accent: "#1a2a8f" }).light.bar);
  assert.equal(blueRed.light.on, "#ffffff");
});

test("yellow stays bright and takes black words", () => {
  assert.equal(albumColors({ bg: "#101010", accent: "#f2c100" }).light.on, "#000000");
});

test("grey, missing and broken palettes are plain black and white", () => {
  for (const colors of [null, undefined, {}, { bg: "#1f1f1f", accent: "#c9c9c9" }, { bg: "red", accent: "}</style>" }, { bg: "#12", accent: "" }]) {
    const { light, dark } = albumColors(colors);
    assert.deepEqual([light.fill, light.on, light.ink], ["#000000", "#ffffff", "#000000"]);
    assert.deepEqual([dark.fill, dark.on, dark.ink], ["#ffffff", "#000000", "#ffffff"]);
  }
});

test("the best track is plain ink when the cover has only one hue", () => {
  assert.equal(albumColors({ bg: "#7a1020", accent: "#d08088" }).dark.best, "#ffffff");
});
