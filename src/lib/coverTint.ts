import type { CoverColors } from "./types";

/**
 * A cover's hue and how much of it to use, for tinting a whole page. Only these
 * two numbers come from the cover; globals.css (`.sleeve`) fixes the lightness
 * for each theme, so text stays readable whatever the artwork.
 */
export type CoverTint = { hue: number; strength: number };

/** #rrggbb to OKLCH chroma and hue. */
export function chromaHue(hex: string): { chroma: number; hue: number } | null {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return null;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const v = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { chroma: Math.hypot(a, v), hue: ((Math.atan2(v, a) * 180) / Math.PI + 360) % 360 };
}

/** Dark versions of these hues turn olive, so another cover colour is better. */
const muddy = (hue: number) => hue > 88 && hue < 128;

export function coverTint(colors: Partial<CoverColors> | null | undefined): CoverTint {
  const found = [colors?.bg, colors?.accent]
    .map((hex) => (hex ? chromaHue(hex) : null))
    // Near-greys have a hue on paper only: a grey cover gets a neutral page.
    .filter((c): c is { chroma: number; hue: number } => c != null && c.chroma >= 0.025);
  const pick = found.find((c) => !muddy(c.hue)) ?? found[0];
  if (!pick) return { hue: 0, strength: 0 };
  return { hue: Math.round(pick.hue), strength: Math.round(Math.min(1, pick.chroma / 0.07) * 100) / 100 };
}

/**
 * The cover's second colour, for buttons and highlights in dark mode. Null when that
 * colour is close to grey: the accent then follows the page's own tint. A white or
 * grey cover ends up with a plain light accent.
 */
export function coverAccent(colors: Partial<CoverColors> | null | undefined): CoverTint | null {
  const found = colors?.accent ? chromaHue(colors.accent) : null;
  if (!found || found.chroma < 0.025) return null;
  return { hue: Math.round(found.hue), strength: Math.round(Math.min(1, found.chroma / 0.07) * 100) / 100 };
}
