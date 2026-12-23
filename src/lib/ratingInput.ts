/**
 * Turn typed text into a score string: "" clears, null means "not a score".
 * Scores go to 10, so bigger whole numbers are read as missing their point:
 * 87 is 8.7 and 875 is 8.75.
 */
export function normalizeRatingInput(value: string): string | null {
  const text = value.trim().replace(",", ".");
  if (text === "") return "";
  let parsed = Number(text);
  if (!Number.isFinite(parsed)) return null;
  if (parsed > 10) {
    if (!/^\d{2,3}$/.test(text)) return null;
    parsed = parsed === 100 ? 10 : parsed / (text.length === 2 ? 10 : 100);
  }
  return String(Math.round(Math.max(0, parsed) * 100) / 100);
}
