/** Kept free of imports, so linking a name adds nothing to a page's download. */

/** Compilations are credited to "Various Artists", which isn't an artist. */
export const isVariousArtists = (name: string) => /^\s*various(\s+artists)?\s*$/i.test(name);

/** Where an artist's name leads. Null when it isn't an artist, so show plain text. */
export function artistHref(name: string): string | null {
  const plain = name.trim();
  return plain && !isVariousArtists(plain) ? `/artist?name=${encodeURIComponent(plain)}` : null;
}
