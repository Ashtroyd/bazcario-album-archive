import type { SupabaseClient } from "@supabase/supabase-js";
import { paginate } from "./paginate";
import { ratingProgress } from "./scoreTier";

/**
 * An album has an overall score from its first track score, so anything that
 * ranks or averages albums must first set aside the ones still being scored:
 * one 10 on track 1 would otherwise top every chart.
 */

/** Shape of an embedded `tracks(count)`. */
export type TrackTotal = { tracks: { count: number }[] | null };

export type TrackScoreRow = { rating: number | string; replay_value: string | null; track: { album_id: string } | null };

export type NamedTrackScoreRow = TrackScoreRow & { track: { id: string; album_id: string; name: string; track_order: number } | null };

/** Every track score of one person, with the album it belongs to. */
export function loadTrackScores(client: SupabaseClient, userId: string): Promise<TrackScoreRow[]> {
  return loadScores<TrackScoreRow>(client, userId, "album_id");
}

/** The same, with each track's name and place on its album. */
export function loadNamedTrackScores(client: SupabaseClient, userId: string): Promise<NamedTrackScoreRow[]> {
  return loadScores<NamedTrackScoreRow>(client, userId, "id, album_id, name, track_order");
}

function loadScores<T>(client: SupabaseClient, userId: string, trackColumns: string): Promise<T[]> {
  return paginate<T>((from, to) =>
    client
      .from("track_ratings")
      .select(`rating, replay_value, track:tracks!inner(${trackColumns})`)
      .eq("user_id", userId)
      .not("rating", "is", null)
      .order("id")
      .range(from, to)
      .abortSignal(AbortSignal.timeout(8000)),
  );
}

/** Tracks scored per album id. */
export function scoredPerAlbum(rows: TrackScoreRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const { track } of rows) if (track) out.set(track.album_id, (out.get(track.album_id) ?? 0) + 1);
  return out;
}

export function albumProgress(album: { id: string } & TrackTotal, scored: Map<string, number>) {
  return ratingProgress(scored.get(album.id) ?? 0, album.tracks?.[0]?.count ?? 0);
}

/** Split rows into finished and still being scored. Rows without an album are dropped. */
export function splitFinished<T extends { album: ({ id: string } & TrackTotal) | null }>(rows: T[], scored: Map<string, number>) {
  const finished: T[] = [];
  const unfinished: T[] = [];
  for (const row of rows) {
    if (row.album) (albumProgress(row.album, scored).complete ? finished : unfinished).push(row);
  }
  return { finished, unfinished };
}
