import { normName } from "./appleMusic";
import { cleanTitle } from "./albumProvider";

/** Listening hours: what `my_listening` returns, and how the page words it. */

export type ListeningRow = { name: string; artist?: string; cover?: string | null; ms: number; plays: number };
export type ListeningYear = {
  ms: number;
  plays: number;
  /** Plays whose length nobody knew. They add no time. */
  unknown: number;
  /** Days with at least one play. */
  days: number;
  months: { month: number; ms: number }[];
  albums: (ListeningRow & { artist: string; cover: string | null })[];
  artists: ListeningRow[];
  /** Years with any plays, newest first. */
  years: number[];
};

/** `?year=` from the address. Anything odd, or a year still to come, means this year. */
export function listeningYear(value: string | string[] | undefined, now: Date): number {
  const current = now.getUTCFullYear();
  const year = typeof value === "string" && /^20\d\d$/.test(value) ? Number(value) : current;
  return year > current ? current : year;
}

/** This year is always offered, even before its first play: that's the fresh start. */
export function yearChoices(years: number[], shown: number, now: Date): number[] {
  return [...new Set([now.getUTCFullYear(), shown, ...years])].sort((a, b) => b - a);
}

/** "48 min", "3 hr 20 min", "126 hr". Minutes stop mattering after ten hours. */
export function listeningTime(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return ms > 0 && minutes === 0 ? "Under 1 min" : `${minutes} min`;
  if (minutes >= 600) return `${Math.round(minutes / 60).toLocaleString("en-GB")} hr`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${rest ? ` ${rest} min` : ""}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Every month so far, quiet ones included, from the first with a play. */
export function monthRows(year: number, months: { month: number; ms: number }[], now: Date): { label: string; ms: number }[] {
  if (!months.length) return [];
  const last = year === now.getUTCFullYear() ? now.getUTCMonth() + 1 : 12;
  const first = Math.min(...months.map((m) => m.month));
  const time = new Map(months.map((m) => [m.month, m.ms]));
  return MONTHS.slice(first - 1, last).map((label, i) => ({ label, ms: time.get(first + i) ?? 0 }));
}

type ArchiveAlbum = { id: string; title: string; artist: string; cover_image_url: string | null };
const albumKey = (title: string, artist: string) => `${normName(cleanTitle(title)) || title.trim().toLowerCase()}|${normName(artist) || artist.trim().toLowerCase()}`;

/** Finds the archive's copy of a played album, by title and artist. */
export function archiveFinder(albums: ArchiveAlbum[]): (title: string, artist: string) => ArchiveAlbum | null {
  const byName = new Map<string, ArchiveAlbum>();
  for (const album of albums) {
    const key = albumKey(album.title, album.artist);
    if (!byName.has(key)) byName.set(key, album);
  }
  return (title, artist) => byName.get(albumKey(title, artist)) ?? null;
}
