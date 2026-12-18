/** Pure helpers for the listening diary (no Supabase, so they're testable). */

export type ListenLike = {
  listened_on: string;
  score: number | string | null;
  created_at?: string;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A YYYY-MM-DD date from 1900 up to one day after `today` (time zones). */
export function isValidListenDate(value: string, today: Date = new Date()): boolean {
  if (!DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return false;
  const max = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
  return d.getTime() >= Date.UTC(1900, 0, 1) && d.getTime() <= max;
}

/** Group listens (newest first) into months, keeping their order. */
export function groupByMonth<T extends ListenLike>(listens: T[]): { key: string; label: string; items: T[] }[] {
  const groups: { key: string; label: string; items: T[] }[] = [];
  for (const listen of listens) {
    const key = listen.listened_on.slice(0, 7);
    let group = groups.at(-1);
    if (!group || group.key !== key) {
      const label = new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      group = { key, label, items: [] };
      groups.push(group);
    }
    group.items.push(listen);
  }
  return groups;
}

/** Scores logged with each listen, oldest first, for a history line. */
export function scoreHistory(listens: ListenLike[]): { date: string; score: number }[] {
  return listens
    .filter((l) => l.score != null && Number.isFinite(Number(l.score)))
    .map((l) => ({ date: l.listened_on, score: Number(l.score), created: l.created_at ?? "" }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.created.localeCompare(b.created))
    .map(({ date, score }) => ({ date, score }));
}

/** A score range around the data (at least 2 points tall, inside 0–10) so small changes show. */
export function sparklineDomain(scores: number[]): [number, number] {
  if (scores.length === 0) return [0, 10];
  let lo = Math.max(0, Math.floor(Math.min(...scores) - 0.5));
  let hi = Math.min(10, Math.ceil(Math.max(...scores) + 0.5));
  if (hi - lo < 2) {
    if (hi < 10) hi = Math.min(10, lo + 2);
    if (hi - lo < 2) lo = Math.max(0, hi - 2);
  }
  return [lo, hi];
}

/** SVG polyline points for scores within `domain` (default 0–10). */
export function sparklinePoints(
  scores: number[],
  width: number,
  height: number,
  pad = 3,
  domain: [number, number] = [0, 10],
): string {
  if (scores.length === 0) return "";
  const [lo, hi] = domain;
  const step = scores.length > 1 ? (width - pad * 2) / (scores.length - 1) : 0;
  return scores
    .map((s, i) => {
      const x = scores.length > 1 ? pad + i * step : width / 2;
      const t = (Math.min(hi, Math.max(lo, s)) - lo) / (hi - lo || 1);
      const y = pad + (1 - t) * (height - pad * 2);
      return `${Math.round(x * 10) / 10},${Math.round(y * 10) / 10}`;
    })
    .join(" ");
}
