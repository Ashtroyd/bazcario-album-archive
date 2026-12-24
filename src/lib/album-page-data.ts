import type { SupabaseClient } from "@supabase/supabase-js";
import type { CommentRow } from "@/components/CommentsThread";
import type { ListenRow } from "@/components/ListenLog";
import { shortNames } from "./albumStory";
import type { EarlierScore } from "./earlierScores";
import type { QueueStatus } from "./listening-queue";
import { findPairings } from "./rate-together-data";
import type { Album, Rating, ReplayValue, Track } from "./types";

type Person = { display_name: string | null; avatar_url: string | null } | null;
type ScoreRow = { track_id: string; user_id: string; rating: number | string; replay_value: ReplayValue | null; notes: string | null };
type OverallRow = { user_id: string; overall_rating: number | string | null; profiles: Person };

export type AlbumFriend = {
  id: string;
  name: string;
  avatar: string | null;
  overall: number | null;
  /** True once they have scored every track. */
  finished: boolean;
  scores: Record<string, number>;
};

const COMMENT_FIELDS = "id, body, created_at, user_id, target_id, author:profiles(display_name, avatar_url)";

/**
 * Everything the album page shows. The lookups run together, so the page waits
 * for the slowest one rather than for all of them in turn; only track comments
 * need the track list first. Other people's rows are limited by RLS.
 */
export async function loadAlbumPage(client: SupabaseClient, me: string, id: string) {
  const tracksQuery = client.from("tracks").select("*").eq("album_id", id).order("track_order");
  const tracksAndComments = async () => {
    const tracks = ((await tracksQuery).data ?? []) as Track[];
    if (tracks.length === 0) return { tracks, trackComments: [] };
    const { data } = await client
      .from("comments")
      .select(COMMENT_FIELDS)
      .eq("target_type", "track")
      .in("target_id", tracks.map((t) => t.id))
      .order("created_at", { ascending: true });
    return { tracks, trackComments: (data ?? []) as unknown as (CommentRow & { target_id: string })[] };
  };

  const readAt = Date.now();
  const [album, { tracks, trackComments }, overalls, scores, listens, queue, history, foundPairings] = await Promise.all([
    client.from("albums").select("*, profiles!albums_created_by_fkey(display_name, avatar_url)").eq("id", id).maybeSingle(),
    tracksAndComments(),
    client.from("ratings").select("*, profiles(display_name, avatar_url)").eq("album_id", id),
    client.from("track_ratings").select("track_id, user_id, rating, replay_value, notes, track:tracks!inner(album_id)").eq("track.album_id", id),
    client
      .from("listens")
      .select("id, listened_on, relisten, note, score, created_at")
      .eq("album_id", id)
      .eq("user_id", me)
      .order("listened_on", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(100),
    client.from("album_listening_queue").select("status").eq("user_id", me).eq("album_id", id).maybeSingle(),
    client
      .from("track_rating_history")
      .select("track_id, rating, scored_at, track:tracks!inner(album_id)")
      .eq("user_id", me)
      .eq("track.album_id", id),
    findPairings(client, id),
  ]);
  if (!album.data) return null;

  const scoreRows = (scores.data ?? []) as unknown as ScoreRow[];
  const mine = new Map(scoreRows.filter((r) => r.user_id === me).map((r) => [r.track_id, r]));
  const earlier = new Map<string, EarlierScore[]>();
  for (const row of (history.data ?? []) as { track_id: string; rating: number | string; scored_at: string }[]) {
    const list = earlier.get(row.track_id) ?? [];
    list.push({ score: Number(row.rating), scoredAt: row.scored_at });
    earlier.set(row.track_id, list);
  }
  const overallRows = (overalls.data ?? []) as unknown as OverallRow[];

  const friendRows = overallRows.filter((r) => r.user_id !== me && r.overall_rating != null);
  const pairings = foundPairings ?? [];
  // Everyone the page names, once each, so the same person is called the same thing throughout.
  const people = new Map(friendRows.map((r) => [r.user_id, r.profiles?.display_name?.trim() || "Friend"]));
  for (const { friend } of pairings) if (!people.has(friend.id)) people.set(friend.id, friend.name);
  const short = shortNames([...people.values()]);
  const names = new Map([...people.keys()].map((person, i) => [person, short[i]]));
  const friends: AlbumFriend[] = friendRows
    .map((r) => {
      const own = scoreRows.filter((s) => s.user_id === r.user_id);
      return {
        id: r.user_id,
        name: names.get(r.user_id)!,
        avatar: r.profiles?.avatar_url ?? null,
        overall: Number(r.overall_rating),
        finished: tracks.length > 0 && own.length >= tracks.length,
        scores: Object.fromEntries(own.map((s) => [s.track_id, Number(s.rating)])),
      };
    })
    .sort((a, b) => Number(b.finished) - Number(a.finished) || a.name.localeCompare(b.name));

  return {
    album: album.data as unknown as Album & { profiles: Person },
    tracks,
    /** Someone whose scores are hidden by a pairing is in `pairings` but not here. */
    friends,
    pairings: pairings.map((p) => ({ ...p, friend: { ...p.friend, name: names.get(p.friend.id)! } })),
    /** False until the database has Rate Together, and for an album with nothing to score. */
    canRateTogether: foundPairings != null && tracks.length > 0,
    myRating: (overallRows.find((r) => r.user_id === me) as unknown as Rating | undefined) ?? null,
    /** Your scores are at least as new as this, so a page can tell an answer from before a save. */
    readAt,
    myScores: tracks.map((t) => {
      const row = mine.get(t.id);
      return { rating: row ? Number(row.rating) : null, replay: row?.replay_value ?? null, notes: row?.notes ?? null, earlier: earlier.get(t.id) ?? [] };
    }),
    trackComments,
    listens: ((listens.data ?? []) as ListenRow[]).map((l) => ({ ...l, score: l.score != null ? Number(l.score) : null })),
    queueStatus: (queue.data?.status as QueueStatus | undefined) ?? null,
  };
}
