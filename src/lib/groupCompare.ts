/** Side-by-side track scores for you and up to 8 friends on one album. */

export const GROUP_MAX_FRIENDS = 8;

export type GroupTrack = { id: string; name: string; order: number };
export type GroupRow = {
  id: string;
  name: string;
  order: number;
  /** One score per person, in the order the people were given (null = not rated). */
  scores: (number | null)[];
  average: number | null;
  /** Gap between the highest and lowest score; null with fewer than 2 scores. */
  spread: number | null;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function buildGroupRows(
  tracks: GroupTrack[],
  people: string[],
  scores: Map<string, Map<string, number>>,
): GroupRow[] {
  return [...tracks]
    .sort((a, b) => a.order - b.order)
    .map((t) => {
      const row = people.map((p) => scores.get(p)?.get(t.id) ?? null);
      const rated = row.filter((n): n is number => n != null);
      return {
        id: t.id,
        name: t.name,
        order: t.order,
        scores: row,
        average: rated.length ? round2(rated.reduce((a, b) => a + b, 0) / rated.length) : null,
        spread: rated.length >= 2 ? round2(Math.max(...rated) - Math.min(...rated)) : null,
      };
    });
}

/** The track the group disagrees on most, and the one it agrees on most (ties → higher average). */
export function groupHighlights(rows: GroupRow[]): { divisive: GroupRow | null; consensus: GroupRow | null } {
  const compared = rows.filter((r) => r.spread != null);
  if (compared.length === 0) return { divisive: null, consensus: null };
  const divisive = [...compared].sort((a, b) => b.spread! - a.spread! || a.order - b.order)[0];
  const consensus = [...compared].sort(
    (a, b) => a.spread! - b.spread! || (b.average ?? 0) - (a.average ?? 0) || a.order - b.order,
  )[0];
  if (divisive.id === consensus.id) return { divisive: null, consensus };
  return { divisive: divisive.spread! > 0 ? divisive : null, consensus };
}

/** Parse ?with=a,b,c into at most 8 known friend ids, keeping order and dropping repeats. */
export function parseGroupParam(value: string | undefined, allowed: string[]): string[] | null {
  if (value == null) return null;
  const ok = new Set(allowed);
  const seen = new Set<string>();
  for (const id of value.split(",")) {
    if (ok.has(id) && !seen.has(id)) seen.add(id);
    if (seen.size === GROUP_MAX_FRIENDS) break;
  }
  return [...seen];
}

/** The ?with= value after adding or removing one friend. */
export function toggleGroupMember(current: string[], id: string): string[] {
  return current.includes(id)
    ? current.filter((x) => x !== id)
    : [...current, id].slice(0, GROUP_MAX_FRIENDS);
}
