import { Vibrant } from "node-vibrant/node";
import type { CoverColors } from "./types";
import { panelColors } from "./coverColors";
import { downloadTrustedCover } from "./coverUrl";

/**
 * Extract an Apple-Music-style palette from a cover image: a dark, readable
 * background tint + a vivid accent + a contrast-safe text color. Server-only.
 * Returns null on any failure (caller falls back to the default theme).
 */
export async function extractColors(
  imageUrl: string,
): Promise<CoverColors | null> {
  try {
    const buf = await downloadTrustedCover(imageUrl);
    if (!buf) return null;
    const p = await new Vibrant(buf).getPalette();

    const bgSwatch = p.DarkVibrant ?? p.DarkMuted ?? p.Vibrant ?? p.Muted;
    if (!bgSwatch) return null;
    const accentSwatch =
      p.Vibrant ?? p.LightVibrant ?? p.LightMuted ?? bgSwatch;

    // Dark enough for white text, with an accent that reads on it.
    const { bg, accent, text } = panelColors({ bg: bgSwatch.hex, accent: accentSwatch.hex });
    return { bg, accent, text };
  } catch {
    return null;
  }
}
