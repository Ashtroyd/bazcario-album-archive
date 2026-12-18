/** Pure helpers for album lists and personal charts. */
import { decadeLabel } from "./stats";

/** Move one id up or down by one place. Returns the same array if it can't move. */
export function moveItem(ids: string[], id: string, direction: "up" | "down"): string[] {
  const i = ids.indexOf(id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const next = [...ids];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** True when `proposed` is a reordering of exactly the same ids. */
export function isSameSet(current: string[], proposed: string[]): boolean {
  if (current.length !== proposed.length) return false;
  const set = new Set(current);
  return new Set(proposed).size === proposed.length && proposed.every((id) => set.has(id));
}

export type ChartRow = {
  album_id: string;
  score: number;
  title: string;
  artist: string;
  release_year: number | null;
  cover_image_url: string | null;
};

export type ChartScope = { kind: "all" } | { kind: "decade"; value: string } | { kind: "year"; value: number };

/** Parse `?by=decade&value=2010s` style params into a scope. */
export function parseChartScope(by: string | undefined, value: string | undefined): ChartScope {
  if (by === "decade" && value && /^\d{4}s$/.test(value)) return { kind: "decade", value };
  if (by === "year" && value && /^\d{4}$/.test(value)) return { kind: "year", value: Number(value) };
  return { kind: "all" };
}

/** Rank albums for a scope: highest score first, ties by title. */
export function buildChart(rows: ChartRow[], scope: ChartScope, limit = 100): ChartRow[] {
  return rows
    .filter((r) =>
      scope.kind === "all"
        ? true
        : scope.kind === "decade"
          ? decadeLabel(r.release_year) === scope.value
          : r.release_year === scope.value,
    )
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** Decades and years that have at least one rated album, newest first, with counts. */
export function chartFacets(rows: ChartRow[]): { decades: [string, number][]; years: [number, number][] } {
  const decades = new Map<string, number>();
  const years = new Map<number, number>();
  for (const r of rows) {
    const d = decadeLabel(r.release_year);
    if (d) decades.set(d, (decades.get(d) ?? 0) + 1);
    if (r.release_year != null) years.set(r.release_year, (years.get(r.release_year) ?? 0) + 1);
  }
  return {
    decades: [...decades].sort((a, b) => b[0].localeCompare(a[0])),
    years: [...years].sort((a, b) => b[0] - a[0]),
  };
}
