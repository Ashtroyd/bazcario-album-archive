/** Year-in-music and all-time recap: pure calculations over your own data. */

export type RecapScope = { kind: "year"; year: number } | { kind: "all" };

export type YearRatingRow = {
  album_id: string;
  overall_rating: number | string | null;
  updated_at: string;
  album: { id: string; title: string; artist: string; cover_image_url: string | null; release_year: number | null; genre: string | null } | null;
};

export type ScoredAlbum = YearRatingRow & { score: number; album: NonNullable<YearRatingRow["album"]> };

/** Parse ?year=2026 or ?year=all; anything else is the current year. */
export function parseRecapScope(value: string | undefined, now = new Date()): RecapScope {
  const current = now.getUTCFullYear();
  if (value === "all") return { kind: "all" };
  const y = Number(value);
  if (Number.isInteger(y) && y >= 2000 && y <= current) return { kind: "year", year: y };
  return { kind: "year", year: current };
}

/** UTC [start, end) of the scope; all-time has no bounds. */
export function scopeBounds(scope: RecapScope): { start: string; end: string } | null {
  if (scope.kind === "all") return null;
  return {
    start: new Date(Date.UTC(scope.year, 0, 1)).toISOString(),
    end: new Date(Date.UTC(scope.year + 1, 0, 1)).toISOString(),
  };
}

export function inScope(iso: string, scope: RecapScope): boolean {
  return scope.kind === "all" || new Date(iso).getUTCFullYear() === scope.year;
}

function toScore(v: number | string | null): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= 10 ? n : null;
}

/** How many albums the recap shows as your top albums. */
export const TOP_ALBUMS = 5;

export type AlbumBars = { id: string; hue: number; tint: number; tracks: { id: string; name: string; score: number | null; friends: number | null }[] };
export type TopTrackRow = { id: string; album_id: string; name: string; scores: { user_id: string; rating: number | string | null }[] | null };

/** Track bars per album: your score for each track, and your friends' average where you have one. */
export function albumBars(rows: TopTrackRow[], me: string, friends: string[], tints: Map<string, { hue: number; strength: number }>): Map<string, AlbumBars> {
  const known = new Set(friends);
  const out = new Map<string, AlbumBars>();
  for (const row of rows) {
    const { hue, strength } = tints.get(row.album_id) ?? { hue: 0, strength: 0 };
    const album = out.get(row.album_id) ?? { id: row.album_id, hue, tint: strength, tracks: [] };
    const score = toScore(row.scores?.find((s) => s.user_id === me)?.rating ?? null);
    const theirs = (row.scores ?? []).filter((s) => known.has(s.user_id)).flatMap((s) => toScore(s.rating) ?? []);
    album.tracks.push({
      id: row.id, name: row.name, score,
      friends: score != null && theirs.length ? theirs.reduce((a, b) => a + b, 0) / theirs.length : null,
    });
    out.set(row.album_id, album);
  }
  return out;
}

/** Your scored albums in scope (by latest rating update), best first. */
export function scoredAlbums(rows: YearRatingRow[], scope: RecapScope): ScoredAlbum[] {
  const out: ScoredAlbum[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const score = toScore(r.overall_rating);
    if (score == null || !r.album || seen.has(r.album_id) || !inScope(r.updated_at, scope)) continue;
    seen.add(r.album_id);
    out.push({ ...r, score, album: r.album });
  }
  return out.sort((a, b) => b.score - a.score || a.album.title.localeCompare(b.album.title));
}

/**
 * "Rating age": the average release year of what you rated, weighted by
 * score so the records you loved count more. Null without release years.
 */
export function ratingAge(albums: ScoredAlbum[]): number | null {
  let weight = 0;
  let sum = 0;
  for (const a of albums) {
    if (a.album.release_year == null || a.score <= 0) continue;
    weight += a.score;
    sum += a.score * a.album.release_year;
  }
  return weight > 0 ? Math.round(sum / weight) : null;
}

export type MonthMood = { month: string; average: number; count: number };

/** Your kindest and harshest months (by average score, months with 2+ albums). */
export function kindestHarshest(albums: ScoredAlbum[]): { kindest: MonthMood | null; harshest: MonthMood | null } {
  const byMonth = new Map<string, number[]>();
  for (const a of albums) {
    const key = a.updated_at.slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), a.score]);
  }
  const months: MonthMood[] = [...byMonth]
    .filter(([, s]) => s.length >= 2)
    .map(([month, s]) => ({ month, count: s.length, average: Math.round((s.reduce((x, y) => x + y, 0) / s.length) * 100) / 100 }));
  if (months.length < 2) return { kindest: null, harshest: null };
  const sorted = months.sort((a, b) => b.average - a.average || a.month.localeCompare(b.month));
  const kindest = sorted[0];
  const harshest = sorted[sorted.length - 1];
  return kindest.average === harshest.average ? { kindest: null, harshest: null } : { kindest, harshest };
}

/** The genre you rated most (ties → higher average). One album doesn't make a favourite genre. */
export function topGenre(albums: ScoredAlbum[]): { genre: string; count: number } | null {
  const counts = new Map<string, { label: string; scores: number[] }>();
  for (const a of albums) {
    const label = a.album.genre?.trim();
    if (!label) continue;
    const key = label.toLowerCase();
    const entry = counts.get(key) ?? { label, scores: [] };
    entry.scores.push(a.score);
    counts.set(key, entry);
  }
  const avg = (s: number[]) => s.reduce((x, y) => x + y, 0) / s.length;
  const best = [...counts.values()].sort(
    (a, b) => b.scores.length - a.scores.length || avg(b.scores) - avg(a.scores) || a.label.localeCompare(b.label),
  )[0];
  return best && best.scores.length >= 2 ? { genre: best.label, count: best.scores.length } : null;
}

/** The days shown in the activity grid: the calendar year, or the last 52 weeks for all-time. */
export function heatmapRange(scope: RecapScope, now = new Date()): { start: string; end: string } {
  if (scope.kind === "year") return { start: `${scope.year}-01-01`, end: `${scope.year}-12-31` };
  const end = now.toISOString().slice(0, 10);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 363)).toISOString().slice(0, 10);
  return { start, end };
}

/** Count activity per UTC day from timestamps or YYYY-MM-DD dates. */
export function dailyCounts(dates: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const d of dates) {
    const key = d.length === 10 ? d : new Date(d).toISOString().slice(0, 10);
    out.set(key, (out.get(key) ?? 0) + 1);
  }
  return out;
}

export type MonthCount = { month: string; count: number };

/** Activity per month (YYYY-MM) between two dates, quiet months included. */
export function monthlyCounts(counts: Map<string, number>, start: string, end: string): MonthCount[] {
  const months = new Map<string, number>();
  const last = end.slice(0, 7);
  for (let y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7)); ; m++) {
    if (m > 12) { m = 1; y++; }
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > last) break;
    months.set(key, 0);
  }
  for (const [day, count] of counts) {
    if (day >= start && day <= end) months.set(day.slice(0, 7), (months.get(day.slice(0, 7)) ?? 0) + count);
  }
  return [...months].map(([month, count]) => ({ month, count }));
}

export type HeatCell = { date: string; count: number; level: 0 | 1 | 2 | 3 | 4 } | null;

/** Weeks (columns, Monday first) of 7 cells; null pads days outside the range. */
export function heatmapWeeks(counts: Map<string, number>, start: string, end: string): HeatCell[][] {
  const startMs = Date.parse(start + "T00:00:00Z");
  const endMs = Date.parse(end + "T00:00:00Z");
  const max = Math.max(0, ...[...counts].filter(([d]) => d >= start && d <= end).map(([, c]) => c));
  const level = (c: number): 0 | 1 | 2 | 3 | 4 => (c === 0 || max === 0 ? 0 : (Math.min(4, Math.ceil((c / max) * 4)) as 1 | 2 | 3 | 4));
  const lead = (new Date(startMs).getUTCDay() + 6) % 7; // days before the first Monday
  const weeks: HeatCell[][] = [];
  let week: HeatCell[] = Array.from({ length: lead }, () => null);
  for (let t = startMs; t <= endMs; t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    const count = counts.get(date) ?? 0;
    week.push({ date, count, level: level(count) });
    if (week.length === 7) {
      weeks.push(week);
      week = [];
    }
  }
  if (week.length) weeks.push([...week, ...Array.from({ length: 7 - week.length }, () => null)]);
  return weeks;
}

/** Active days and the longest run of consecutive active days. */
export function streaks(counts: Map<string, number>): { activeDays: number; longest: number } {
  const days = [...counts].filter(([, c]) => c > 0).map(([d]) => Date.parse(d + "T00:00:00Z")).sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    run = i > 0 && days[i] - days[i - 1] === 86_400_000 ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return { activeDays: days.length, longest };
}

export type FriendScore = { user_id: string; album_id: string; overall_rating: number | string | null };

/** The album where you and one friend are furthest apart. */
export function biggestDisagreement<P extends { id: string }>(
  albums: ScoredAlbum[],
  friendRows: FriendScore[],
  people: P[],
): { album: ScoredAlbum; person: P; mine: number; theirs: number; gap: number } | null {
  const mine = new Map(albums.map((a) => [a.album_id, a]));
  const byId = new Map(people.map((p) => [p.id, p]));
  let best: { album: ScoredAlbum; person: P; mine: number; theirs: number; gap: number } | null = null;
  for (const r of friendRows) {
    const own = mine.get(r.album_id);
    const person = byId.get(r.user_id);
    const theirs = toScore(r.overall_rating);
    if (!own || !person || theirs == null) continue;
    const gap = Math.round(Math.abs(own.score - theirs) * 100) / 100;
    if (!best || gap > best.gap) best = { album: own, person, mine: own.score, theirs, gap };
  }
  return best && best.gap > 0 ? best : null;
}
