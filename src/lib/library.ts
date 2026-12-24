/** Choosing and ordering the albums on the Library page. */

export type LibraryAlbum = {
  id: string;
  title: string;
  artist: string;
  year: number | null;
  genre: string | null;
  cover: string | null;
  hue: number;
  /** How much of the hue to use: 0 for a grey cover, up to 1. */
  tint: number;
  addedAt: string;
  /** In running order. `friends` is their average, and stays null until you've scored the track. */
  tracks: { id: string; name: string; score: number | null; friends: number | null }[];
  /** Your side of it. Null when you haven't started the album. */
  mine: { score: number | null; at: string } | null;
  /** The average of friends who finished it or, if nobody has, of those still scoring. */
  friends: { score: number; who: string; finished: boolean; at: string } | null;
  /** Points between the highest and lowest finished score among you and your friends. */
  apart: number | null;
};

export type LibraryScope = "mine" | "friends" | "all";
export type LibrarySort = "recent" | "score" | "split" | "colour" | "year" | "title";
export type LibraryStatus = "any" | "finished" | "started" | "unscored" | "friends";
export type LibraryView = "large" | "covers" | "list";
export type LibraryQuery = { scope: LibraryScope; sort: LibrarySort; status: LibraryStatus; q: string; genre: string; year: string };

/** The large covers, here and on an artist's page. */
export const LARGE_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-[1.375rem] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] lg:gap-x-[1.375rem] lg:gap-y-[1.875rem]";

/** Cookie holding the chosen view, so the server draws the right one first time. */
export const VIEW_COOKIE = "library-view";

export const SCOPES: { value: LibraryScope; label: string }[] = [
  { value: "mine", label: "Mine" },
  { value: "friends", label: "Friends" },
  { value: "all", label: "Everything" },
];

export const STATUSES: { value: LibraryStatus; label: string }[] = [
  { value: "any", label: "Any" },
  { value: "finished", label: "Finished" },
  { value: "started", label: "In Progress" },
  { value: "unscored", label: "Not Scored by You" },
  { value: "friends", label: "Scored by Friends" },
];

export function sorts(scope: LibraryScope): { value: LibrarySort; label: string }[] {
  return [
    { value: "recent", label: scope === "all" ? "Newest Added" : "Recently Scored" },
    { value: "score", label: scope === "friends" ? "Friends’ Highest" : "Highest Score" },
    { value: "split", label: "Most Argued Over" },
    { value: "colour", label: "By Colour" },
    { value: "year", label: "Release Year" },
    { value: "title", label: "A to Z" },
  ];
}

const oneOf = <T extends string>(options: { value: T }[], value: string | null | undefined): T =>
  options.find((o) => o.value === value)?.value ?? options[0].value;

export function parseView(value: string | null | undefined): LibraryView {
  return value === "covers" || value === "list" ? value : "large";
}

export function parseQuery(params: { get(name: string): string | null }): LibraryQuery {
  const scope = oneOf(SCOPES, params.get("scope"));
  return {
    scope,
    sort: oneOf(sorts(scope), params.get("sort")),
    status: oneOf(STATUSES, params.get("rating")),
    q: params.get("q") ?? "",
    genre: params.get("genre") ?? "",
    year: params.get("year") ?? "",
  };
}

export const scoredCount = (a: LibraryAlbum) => a.tracks.filter((t) => t.score != null).length;
export const isFinished = (a: LibraryAlbum) => a.tracks.length > 0 && scoredCount(a) === a.tracks.length;

export function inScope(a: LibraryAlbum, scope: LibraryScope): boolean {
  return scope === "all" || (scope === "mine" ? a.mine : a.friends) != null;
}

export function hasStatus(a: LibraryAlbum, status: LibraryStatus): boolean {
  if (status === "finished") return isFinished(a);
  if (status === "started") return a.mine != null && !isFinished(a);
  if (status === "unscored") return scoredCount(a) === 0;
  if (status === "friends") return a.friends != null;
  return true;
}

/** Ignore case and accents, so "bjork" finds "Björk". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Bigger first, with missing values always last. */
const down = (a: number | null, b: number | null) => (a == null || b == null ? Number(a == null) - Number(b == null) : b - a);

const byTitle = (a: LibraryAlbum, b: LibraryAlbum) => a.title.localeCompare(b.title, "en");

function comparator(scope: LibraryScope, sort: LibrarySort): (a: LibraryAlbum, b: LibraryAlbum) => number {
  const friends = scope === "friends";
  switch (sort) {
    case "score": {
      // One 10 on track 1 isn't a favourite album: finished ones rank first.
      const done = (a: LibraryAlbum) => (friends ? a.friends?.finished === true : isFinished(a));
      const score = (a: LibraryAlbum) => (friends ? a.friends : a.mine)?.score ?? null;
      return (a, b) => Number(done(b)) - Number(done(a)) || down(score(a), score(b)) || byTitle(a, b);
    }
    case "split":
      return (a, b) => down(a.apart, b.apart) || byTitle(a, b);
    case "colour":
      // Grey covers have no hue, so they go at the end.
      return (a, b) => Number(a.tint === 0) - Number(b.tint === 0) || a.hue - b.hue || byTitle(a, b);
    case "year":
      return (a, b) => down(a.year, b.year) || byTitle(a, b);
    case "title":
      return byTitle;
    default: {
      const at = (a: LibraryAlbum) => (scope === "all" ? a.addedAt : ((friends ? a.friends : a.mine)?.at ?? ""));
      return (a, b) => at(b).localeCompare(at(a)) || byTitle(a, b);
    }
  }
}

export function browseLibrary(albums: LibraryAlbum[], query: LibraryQuery): LibraryAlbum[] {
  const words = plain(query.q).split(/\s+/).filter(Boolean);
  return albums
    .filter((a) => {
      if (!inScope(a, query.scope) || !hasStatus(a, query.status)) return false;
      if (query.genre && a.genre !== query.genre) return false;
      if (query.year && String(a.year) !== query.year) return false;
      const text = plain(`${a.title} ${a.artist}`);
      return words.every((w) => text.includes(w));
    })
    .sort(comparator(query.scope, query.sort));
}
