/** One or two plain sentences about how you scored an album. */

export type StoryTrack = { id: string; name: string; score: number | null };
export type StoryFriend = { name: string; scores: Record<string, number> };

const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

/** How scores move across the running order. Null when it is too short or no pattern stands out. */
export function albumShape(scores: number[]): string | null {
  if (scores.length < 6) return null;
  const cut = Math.round(scores.length / 3);
  const [start, middle, end] = [scores.slice(0, cut), scores.slice(cut, -cut), scores.slice(-cut)].map(mean);
  const step = 0.6;
  if (middle - start >= step && middle - end >= step) return "Peaks in the middle.";
  if (start - middle >= step && end - middle >= step) return "Dips in the middle.";
  if (start - end >= step) return "Front-loaded.";
  if (end - start >= step) return "Gets better as it goes.";
  if (Math.max(...scores) - Math.min(...scores) <= 1.5) return "Steady all the way through.";
  return null;
}

/** The track where you and one friend are furthest apart, if it is 2 points or more. */
export function biggestSplit(tracks: StoryTrack[], friends: StoryFriend[]) {
  let best: { track: string; friend: string; mine: number; theirs: number; gap: number } | null = null;
  for (const t of tracks) {
    if (t.score == null) continue;
    for (const f of friends) {
      const theirs = f.scores[t.id];
      if (theirs == null) continue;
      const gap = Math.abs(t.score - theirs);
      if (gap >= 2 && (!best || gap > best.gap)) best = { track: t.name, friend: f.name, mine: t.score, theirs, gap };
    }
  }
  return best;
}

/** The sentence for a finished album; "" until every track has a score. */
export function albumStory(tracks: StoryTrack[], friends: StoryFriend[]): string {
  const scores = tracks.map((t) => t.score);
  if (tracks.length === 0 || scores.some((s) => s == null)) return "";
  const own = scores as number[];
  const top = Math.max(...own);
  const best = tracks.filter((t) => t.score === top);
  const split = biggestSplit(tracks, friends);
  const parts = [
    albumShape(own),
    tracks.length > 1 && best.length <= 2 ? sentence(`Best: ${best.map((t) => t.name).join(" and ")}`) : null,
    split ? `${split.track} splits you and ${split.friend}, ${trackScore(split.mine)} against ${trackScore(split.theirs)}.` : null,
  ];
  return parts.filter(Boolean).join(" ");
}

/** Add a full stop unless the text (a track called "SIREN!!", say) already ends the sentence. */
const sentence = (text: string) => (/[.!?…]$/.test(text) ? text : `${text}.`);

/** A track score with at least one decimal, so columns line up: 7.0, 8.4, 9.25. */
export function trackScore(n: number): string {
  const shown = Math.round(n * 100) / 100;
  return Number.isInteger(Math.round(shown * 1000) / 100) ? shown.toFixed(1) : shown.toFixed(2);
}

/** First names, or full names where two people share one. */
export function shortNames(names: string[]): string[] {
  const first = names.map((n) => n.trim().split(/\s+/)[0] || n);
  return names.map((n, i) => (first.filter((f) => f === first[i]).length > 1 ? n : first[i]));
}

/** "Priya", "Priya and Theo", "Priya, Theo and Jo". */
export function listNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
