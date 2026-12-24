export type NavSection = "home" | "library" | "friends" | "activity";

const PREFIXES: [string, NavSection][] = [
  ["/albums", "library"],
  ["/album/", "library"],
  ["/artist", "library"],
  ["/songs", "library"],
  ["/queue", "library"],
  ["/diary", "library"],
  ["/lists", "library"],
  ["/charts", "library"],
  ["/friends", "friends"],
  ["/activity", "activity"],
  ["/announcements", "activity"],
  ["/notifications", "activity"],
  ["/stats", "home"],
  ["/listening", "home"],
  ["/recap", "home"],
  ["/favourites", "home"],
];

/** Which phone tab a page belongs to. None for adding an album or the profile. */
export function navSection(pathname: string): NavSection | null {
  if (pathname === "/") return "home";
  if (pathname === "/album/new") return null;
  return PREFIXES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? null;
}
