import { getFriendProfiles } from "@/lib/ghost";
import { buildListening, RECENT_MS, type FriendListening, type NowPlayingRow } from "@/lib/now-playing";

/**
 * What friends are playing or played in the last day. RLS decides who shows
 * up: accepted friends who share their listening. Pass `userId` for one friend.
 */
export async function getFriendsListening(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  me: string,
  userId?: string,
): Promise<FriendListening[]> {
  const now = Date.now();
  let query = supabase
    .from("now_playing")
    .select("user_id, spotify_track_id, spotify_album_id, track_name, artist_name, album_name, cover_url, playing_until")
    .gt("playing_until", new Date(now - RECENT_MS).toISOString())
    .order("playing_until", { ascending: false })
    .limit(20);
  query = userId ? query.eq("user_id", userId) : query.neq("user_id", me);
  const { data } = await query;
  const rows = (data ?? []) as (NowPlayingRow & { user_id: string })[];
  if (rows.length === 0) return [];

  const [people, { data: mappings }] = await Promise.all([
    getFriendProfiles(supabase, rows.map((r) => r.user_id)),
    supabase
      .from("spotify_album_mappings")
      .select("spotify_album_id, album_id")
      .in("spotify_album_id", [...new Set(rows.map((r) => r.spotify_album_id))]),
  ]);
  const albumIds = new Map<string, string>(
    ((mappings ?? []) as { spotify_album_id: string; album_id: string }[]).map((m) => [m.spotify_album_id, m.album_id]),
  );
  return buildListening(rows, people, albumIds, now);
}
