/** A path on this site to continue to, or "/" if it could lead anywhere else. */
export function safePath(value: unknown): string {
  // Browsers read "/\" as "//", which starts another site's address.
  return typeof value === "string" && /^\/(?![/\\])/.test(value) ? value : "/";
}

/** Adds where to go next to a sign-in or sign-up address. */
export function withNext(path: string, next: string): string {
  return next === "/" ? path : `${path}${path.includes("?") ? "&" : "?"}redirect=${encodeURIComponent(next)}`;
}
