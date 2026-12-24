/* eslint-disable @typescript-eslint/no-explicit-any */
// Loosely typed around the untyped Supabase client (see lib/supabase/*).

import {
  disagreementGap,
  relevantComments,
  type RawComment,
} from "@/lib/notification-rules";
import type { SentItem } from "@/lib/album-sends";
import { countNewSends, loadSentToMe } from "@/lib/album-sends-data";
import { getFriendProfiles } from "@/lib/ghost";
import {
  commentCoveredByPairing,
  countUnreadPairings,
  ratingCoveredByPairing,
  toPairingItems,
  type PairingItem,
} from "@/lib/rate-together";
import { loadPairings } from "@/lib/rate-together-data";

export type NotifItem = {
  id: string;
  /**
   * comment     — someone commented on an album (or one of its tracks) you
   *               created or rated
   * compare     — a friend rated an album you've also rated
   * disagree    — …and their score is far from yours
   * reaction    — a friend reacted to your rating or listen
   */
  kind: "comment" | "compare" | "disagree" | "reaction";
  at: string;
  actor: { id: string; name: string | null; avatar: string | null };
  album: { id: string; title: string; cover: string | null } | null;
  /** Comment body, for comment items. */
  text?: string | null;
  /** Track name, when a comment is on a specific track. */
  trackName?: string | null;
  /** Their album score, for compare/disagree items. */
  score?: number | null;
  /** Your album score, for compare/disagree items. */
  myScore?: number | null;
  /** For reaction items: the emoji and what it was on. */
  emoji?: string;
  reactedTo?: "rating" | "listen";
  unread: boolean;
};

export type FriendRequestItem = {
  id: string;
  at: string;
  requester: { id: string; name: string | null; avatar: string | null };
};

/** How many recent rows to scan per source. Keeps every query bounded. */
const SCAN_LIMIT = 50;

async function myLastSeen(supabase: any, me: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("last_seen_notifications")
    .eq("id", me)
    .maybeSingle();
  if (error) return null; // column may not exist yet (pre-migration)
  return data?.last_seen_notifications ?? null;
}

/** Albums I created plus albums I've rated, and my score on each. */
async function myAlbumContext(supabase: any, me: string) {
  const [{ data: created }, { data: rated }] = await Promise.all([
    supabase.from("albums").select("id").eq("created_by", me),
    supabase.from("ratings").select("album_id, overall_rating").eq("user_id", me),
  ]);
  const myScores = new Map<string, number | null>(
    (rated ?? []).map((r: any) => [
      r.album_id as string,
      r.overall_rating != null ? Number(r.overall_rating) : null,
    ]),
  );
  const relevant = new Set<string>([
    ...(created ?? []).map((a: any) => a.id as string),
    ...myScores.keys(),
  ]);
  return { relevant, myScores };
}

/**
 * Recent comments by others on albums I care about, including comments on
 * individual tracks. Scans the newest comments then filters in memory, so no
 * query ever carries an unbounded `in (...)` list.
 */
async function recentRelevantComments(
  supabase: any,
  me: string,
  relevant: Set<string>,
  since: string | null,
) {
  let query = supabase
    .from("comments")
    .select(
      "id, user_id, body, created_at, target_type, target_id, profiles(display_name, avatar_url)",
    )
    .in("target_type", ["album", "track"])
    .neq("user_id", me)
    .order("created_at", { ascending: false })
    .limit(SCAN_LIMIT);
  if (since) query = query.gt("created_at", since);
  const { data } = await query;
  type CommentScanRow = RawComment & {
    body: string;
    created_at: string;
    profiles: { display_name: string | null; avatar_url: string | null } | null;
  };
  const rows = (data ?? []) as CommentScanRow[];

  const trackIds = rows
    .filter((c) => c.target_type === "track")
    .map((c) => c.target_id);
  const trackInfo = new Map<string, { albumId: string; name: string }>();
  if (trackIds.length) {
    const { data: tracks } = await supabase
      .from("tracks")
      .select("id, album_id, name")
      .in("id", trackIds);
    for (const t of tracks ?? []) {
      trackInfo.set(t.id, { albumId: t.album_id, name: t.name });
    }
  }
  const trackAlbum = new Map(
    [...trackInfo].map(([id, info]) => [id, info.albumId]),
  );
  return relevantComments(rows, trackAlbum, relevant, me).map((c) => ({
    ...c,
    trackName:
      c.target_type === "track" ? trackInfo.get(c.target_id)?.name ?? null : null,
  }));
}

/** Friends' recent ratings on albums I've also rated. */
async function recentFriendRatings(
  supabase: any,
  me: string,
  myScores: Map<string, number | null>,
  since: string | null,
) {
  if (myScores.size === 0) return [];
  let query = supabase
    .from("ratings")
    .select(
      "id, user_id, album_id, overall_rating, updated_at, albums(id,title,cover_image_url), profiles(display_name, avatar_url)",
    )
    .neq("user_id", me)
    .not("overall_rating", "is", null)
    .order("updated_at", { ascending: false })
    .limit(SCAN_LIMIT);
  if (since) query = query.gt("updated_at", since);
  const { data } = await query;
  const rows = ((data ?? []) as any[]).filter((r) => myScores.has(r.album_id));
  // Friends with "hide my activity" on don't show up here.
  const people = await getFriendProfiles(supabase, [...new Set(rows.map((r) => r.user_id as string))]);
  return rows.filter((r) => !people.get(r.user_id)?.hidden);
}

/** Recent reactions from others on my ratings and listens. */
async function recentReactions(supabase: any, me: string, since: string | null) {
  let query = supabase
    .from("reactions")
    .select("id, user_id, target_type, target_id, emoji, created_at")
    .eq("target_owner", me)
    .neq("user_id", me)
    .order("created_at", { ascending: false })
    .limit(SCAN_LIMIT);
  if (since) query = query.gt("created_at", since);
  const { data, error } = await query;
  if (error) return []; // table may not exist yet (pre-migration)
  return (data ?? []) as {
    id: string;
    user_id: string;
    target_type: "rating" | "listen";
    target_id: string;
    emoji: string;
    created_at: string;
  }[];
}

async function countNewReactions(supabase: any, me: string, since: string) {
  const { count, error } = await supabase
    .from("reactions")
    .select("id", { count: "exact", head: true })
    .eq("target_owner", me)
    .neq("user_id", me)
    .gt("created_at", since);
  return error ? 0 : count ?? 0;
}

/** Unread count for the nav bell. */
export async function getUnreadCount(supabase: any, me: string): Promise<number> {
  const { count: reqCount } = await supabase
    .from("friendships")
    .select("*", { count: "exact", head: true })
    .eq("friend_id", me)
    .eq("status", "pending");

  const lastSeen = await myLastSeen(supabase, me);
  if (!lastSeen) return reqCount ?? 0;

  const { relevant, myScores } = await myAlbumContext(supabase, me);
  const [comments, ratings, reactions, sends, pairings] = await Promise.all([
    recentRelevantComments(supabase, me, relevant, lastSeen),
    recentFriendRatings(supabase, me, myScores, lastSeen),
    countNewReactions(supabase, me, lastSeen),
    countNewSends(supabase, me, lastSeen),
    loadPairings(supabase),
  ]);
  const newComments = comments.filter((c) => !commentCoveredByPairing(pairings, c.user_id, c.albumId, c.created_at));
  const newRatings = ratings.filter((r) => !ratingCoveredByPairing(pairings, r.user_id, r.album_id));
  return (
    (reqCount ?? 0) + newComments.length + newRatings.length + reactions + sends +
    countUnreadPairings(pairings, new Date(lastSeen).getTime())
  );
}

/** Full notification data for the Activity → Notifications tab. */
export async function getNotifications(
  supabase: any,
  me: string,
): Promise<{ requests: FriendRequestItem[]; sent: SentItem[]; pairings: PairingItem[]; items: NotifItem[] }> {
  const lastSeen = await myLastSeen(supabase, me);
  const seenTs = lastSeen ? new Date(lastSeen).getTime() : 0;

  const { data: reqRows } = await supabase
    .from("friendships")
    .select(
      "id, created_at, requester:profiles!friendships_user_id_fkey(id, display_name, avatar_url)",
    )
    .eq("friend_id", me)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  const requests: FriendRequestItem[] = (reqRows ?? []).map((r: any) => ({
    id: r.id,
    at: r.created_at,
    requester: {
      id: r.requester?.id,
      name: r.requester?.display_name ?? null,
      avatar: r.requester?.avatar_url ?? null,
    },
  }));

  const { relevant, myScores } = await myAlbumContext(supabase, me);
  const [comments, ratings, reactions, sent, pairings] = await Promise.all([
    recentRelevantComments(supabase, me, relevant, null),
    recentFriendRatings(supabase, me, myScores, null),
    recentReactions(supabase, me, null),
    loadSentToMe(supabase, me, seenTs),
    loadPairings(supabase),
  ]);

  // Album details for comment items (ratings already join their album).
  const commentAlbumIds = [...new Set(comments.map((c) => c.albumId))];
  const albumMap = new Map<string, any>();
  if (commentAlbumIds.length) {
    const { data: albums } = await supabase
      .from("albums")
      .select("id, title, cover_image_url")
      .in("id", commentAlbumIds);
    for (const a of albums ?? []) albumMap.set(a.id, a);
  }

  const items: NotifItem[] = [];

  for (const c of comments) {
    const al = albumMap.get(c.albumId);
    items.push({
      id: `c${c.id}`,
      kind: "comment",
      at: c.created_at,
      actor: {
        id: c.user_id,
        name: c.profiles?.display_name ?? null,
        avatar: c.profiles?.avatar_url ?? null,
      },
      album: al ? { id: al.id, title: al.title, cover: al.cover_image_url } : null,
      text: c.body,
      trackName: c.trackName,
      unread: new Date(c.created_at).getTime() > seenTs && !commentCoveredByPairing(pairings, c.user_id, c.albumId, c.created_at),
    });
  }

  for (const r of ratings) {
    if (!r.albums || ratingCoveredByPairing(pairings, r.user_id, r.album_id)) continue;
    const score = Number(r.overall_rating);
    const myScore = myScores.get(r.album_id) ?? null;
    items.push({
      id: `rc${r.id}`,
      kind: disagreementGap(myScore, score) != null ? "disagree" : "compare",
      at: r.updated_at,
      actor: {
        id: r.user_id,
        name: r.profiles?.display_name ?? null,
        avatar: r.profiles?.avatar_url ?? null,
      },
      album: {
        id: r.albums.id,
        title: r.albums.title,
        cover: r.albums.cover_image_url,
      },
      score,
      myScore,
      unread: new Date(r.updated_at).getTime() > seenTs,
    });
  }

  if (reactions.length) {
    const ratingIds = reactions.filter((r) => r.target_type === "rating").map((r) => r.target_id);
    const listenIds = reactions.filter((r) => r.target_type === "listen").map((r) => r.target_id);
    const [people, { data: ratingRows }, { data: listenRows }] = await Promise.all([
      getFriendProfiles(supabase, [...new Set(reactions.map((r) => r.user_id))]),
      ratingIds.length
        ? supabase.from("ratings").select("id, albums(id,title,cover_image_url)").in("id", ratingIds)
        : Promise.resolve({ data: [] }),
      listenIds.length
        ? supabase.from("listens").select("id, albums(id,title,cover_image_url)").in("id", listenIds)
        : Promise.resolve({ data: [] }),
    ]);
    const targetAlbum = new Map<string, any>();
    for (const row of [...(ratingRows ?? []), ...(listenRows ?? [])]) targetAlbum.set(row.id, row.albums);
    for (const r of reactions) {
      const al = targetAlbum.get(r.target_id);
      if (!al) continue;
      const person = people.get(r.user_id);
      items.push({
        id: `x${r.id}`,
        kind: "reaction",
        at: r.created_at,
        actor: { id: r.user_id, name: person?.name ?? null, avatar: person?.avatar ?? null },
        album: { id: al.id, title: al.title, cover: al.cover_image_url },
        emoji: r.emoji,
        reactedTo: r.target_type,
        unread: new Date(r.created_at).getTime() > seenTs,
      });
    }
  }

  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return { requests, sent, pairings: toPairingItems(pairings, seenTs), items: items.slice(0, 30) };
}
