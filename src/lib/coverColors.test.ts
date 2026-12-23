import assert from "node:assert/strict";
import test from "node:test";
import { contrast, mix, panelColors } from "./coverColors";

test("contrast matches the WCAG extremes", () => {
  assert.equal(Math.round(contrast("#ffffff", "#000000")), 21);
  assert.equal(contrast("#777777", "#777777"), 1);
  assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
});

test("every panel text colour reads on every background, however light the saved one is", () => {
  for (const bg of ["#149c64", "#ffffff", "#f5d90a", "#ff5a36", "#09090b", "#2f6bff", "#8a8a8a"]) {
    for (const accent of ["#1b1464", "#ffffff", "#c96442", bg]) {
      const c = panelColors({ bg, accent });
      for (const under of [c.bg, c.bgDeep]) {
        for (const over of [c.text, c.muted, c.accent]) {
          assert.ok(contrast(over, under) >= 4.5, `${over} on ${under} from ${bg}`);
        }
      }
    }
  }
});

test("a background that is already dark is left alone, and bad values fall back", () => {
  assert.equal(panelColors({ bg: "#102a3a" }).bg, "#102a3a");
  assert.equal(panelColors({ bg: "teal" }).bg, "#3a3632");
  assert.equal(panelColors(null).accent, "#f4d9cc");
});
