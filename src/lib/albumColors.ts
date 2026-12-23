import type { CoverColors } from "./types";
import { contrast } from "./coverColors";
import { chromaHue } from "./coverTint";

/** The strongest greys words sit on: a grey fill (`--ivory`) on the page in light, on a group in dark. */
export const FILL = { light: "#e3e3e9", dark: "#323236" };

/**
 * The colours an album page takes from its cover. Only hue and strength come from the artwork;
 * the lightness is worked out here, so words always reach 4.5:1 and bars 3:1.
 */
export type ThemeAccent = {
  /** The main button and the slider, and the words on the button. */
  fill: string;
  on: string;
  /** Artist, links and other coloured words. */
  ink: string;
  /** Track bars, and the best track among them. */
  bar: string;
  best: string;
};
type Tint = { hue: number; strength: number };

function linear(L: number, C: number, H: number) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
const shows = (rgb: number[]) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);

/** OKLCH to #rrggbb, easing the strength down until a screen can show it. */
function tone(L: number, C: number, H: number): string {
  let chroma = C;
  if (!shows(linear(L, C, H))) {
    let low = 0;
    let high = C;
    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      if (shows(linear(L, mid, H))) low = mid;
      else high = mid;
    }
    chroma = low;
  }
  return `#${linear(L, chroma, H)
    .map((v) => Math.min(1, Math.max(0, v)))
    .map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
    .map((v) => Math.round(v * 255).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** The tone nearest the middle that still reads on `ground`: darker ones for light grounds, lighter for dark. */
function readable({ hue, strength }: Tint, ground: string, way: "darker" | "lighter", ratio = 4.5): string {
  const step = way === "lighter" ? 0.005 : -0.005;
  for (let L = way === "lighter" ? 0.4 : 0.95; L >= 0.2 && L <= 0.96; L += step) {
    const colour = tone(L, 0.21 * strength, hue);
    if (contrast(colour, ground) >= ratio) return colour;
  }
  return way === "lighter" ? "#ffffff" : "#000000";
}

/** Oranges and yellows go brown under white words, so they stay bright and take black ones. */
const bright = ({ hue, strength }: Tint) => strength >= 0.5 && hue >= 55 && hue <= 115;
const brightFill = ({ hue, strength }: Tint) => tone(Math.min(0.83, 0.76 + (0.07 * (hue - 55)) / 30), 0.18 * strength, hue);

function read(hex?: string): Tint | null {
  const found = hex ? chromaHue(hex) : null;
  return found && found.chroma >= 0.025 ? { hue: found.hue, strength: Math.min(1, found.chroma / 0.07) } : null;
}

export function albumColors(colors: Partial<CoverColors> | null | undefined): { light: ThemeAccent; dark: ThemeAccent } {
  const first = read(colors?.bg);
  const second = read(colors?.accent);
  const main = second ?? first;
  // A grey, black or white cover: black on light, white on dark.
  if (!main) {
    return {
      light: { fill: "#000000", on: "#ffffff", ink: "#000000", bar: "#8a8a8e", best: "#000000" },
      dark: { fill: "#ffffff", on: "#000000", ink: "#ffffff", bar: "#7c7c80", best: "#ffffff" },
    };
  }
  const bars = first ?? main;
  const fill = bright(main) ? brightFill(main) : readable(main, "#ffffff", "darker");
  const on = bright(main) ? "#000000" : "#ffffff";
  const darkInk = readable(main, FILL.dark, "lighter");
  // Two shades of one hue don't stand apart, so the best track is then black or white.
  const apart = Math.abs(((bars.hue - main.hue + 540) % 360) - 180) >= 40;
  return {
    light: {
      fill, on,
      ink: readable(main, FILL.light, "darker"),
      bar: readable(bars, "#f2f2f7", "darker", bright(bars) ? 3 : 3.6),
      best: !apart ? "#000000" : bright(main) ? readable(main, "#f2f2f7", "darker", 3) : fill,
    },
    dark: {
      fill, on,
      ink: darkInk,
      bar: bright(bars) ? brightFill(bars) : tone(0.62, 0.18 * bars.strength, bars.hue),
      best: !apart ? "#ffffff" : bright(main) ? fill : darkInk,
    },
  };
}
