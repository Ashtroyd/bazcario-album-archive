import type { CoverColors } from "./types";

/** Pure colour helpers for cover-tinted panels. Safe on the server and in the browser. */

const channels = (hex: string) => {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
};
const toHex = (rgb: number[]) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** Blend `amount` (0–1) of `other` into a #rrggbb color. */
export function mix(hex: string, other: string, amount: number): string {
  const b = channels(other);
  return toHex(channels(hex).map((c, i) => c + (b[i] - c) * amount));
}

/** Relative luminance (0–1) of a #rrggbb color. */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rrggbb colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Lighten a color in steps until it reads on `bg` (4.5:1). */
export function ensureReadable(color: string, bg: string): string {
  let out = color;
  for (let i = 0; i < 40 && contrast(out, bg) < 4.5; i++) out = mix(out, "#ffffff", 0.08);
  return out;
}

/** Darken a background until white text has room to spare, so quieter text also reads. */
export function darkEnough(bg: string): string {
  let out = bg;
  for (let i = 0; i < 60 && contrast("#ffffff", out) < 6; i++) out = mix(out, "#000000", 0.04);
  return out;
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Colours for a cover-tinted panel. Saved palettes are checked again here
 * because older ones can be too light for white text.
 */
export function panelColors(saved: Partial<CoverColors> | null | undefined, fallback = { bg: "#3a3632", accent: "#f4d9cc" }) {
  const bg = darkEnough(saved?.bg && HEX.test(saved.bg) ? saved.bg : fallback.bg);
  const accent = ensureReadable(saved?.accent && HEX.test(saved.accent) ? saved.accent : fallback.accent, bg);
  return {
    bg,
    /** Solid, darker end for gradients: a see-through one lets the page's own colour wash out the text. */
    bgDeep: mix(bg, "#000000", 0.16),
    text: "#ffffff",
    /** Quieter text; 4.5:1 or better on `bg`. */
    muted: ensureReadable(mix(bg, "#ffffff", 0.78), bg),
    accent,
  };
}
