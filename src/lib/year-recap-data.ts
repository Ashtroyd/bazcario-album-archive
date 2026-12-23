import type { SupabaseClient } from "@supabase/supabase-js";
import type { HubPerson } from "./friends-hub";
import { loadHubRatings } from "./friends-hub-data";
import { loadTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "./finished";
import { paginate } from "./paginate";
import { coverTint } from "./coverTint";
import type { CoverColors } from "./types";
import { albumBars, heatmapRange, scopeBounds, scoredAlbums, TOP_ALBUMS, type AlbumBars, type RecapScope, type TopTrackRow, type YearRatingRow } from "./yearRecap";

const TIMEOUT = 8000;

type RatingRow = YearRatingRow & { album: (NonNullable<YearRatingRow["album"]> & TrackTotal & { cover_colors: CoverColors | null }) | null };

function nextDay(date: string): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Everything the year / all-time recap needs, for the signed-in user. */
export async function loadYearRecap(client: SupabaseClient, me: string, scope: RecapScope, now = new Date()) {
  const range = heatmapRange(scope, now);
  const bounds = scopeBounds(scope);

  const ratingsPromise = paginate<RatingRow>((from, to) =>
    client
      .from("ratings")
      .select("album_id, overall_rating, updated_at, album:albums(id, title, artist, cover_image_url, cover_colors, release_year, genre, tracks(count))")
      .eq("user_id", me)
      .not("overall_rating", "is", null)
      .order("updated_at", { ascending: false })
      .range(from, to)
      .abortSignal(AbortSignal.timeout(TIMEOUT)),
  );
  const trackDatesPromise = paginate<{ updated_at: string }>((from, to) =>
    client
      .from("track_ratings")
      .select("updated_at")
      .eq("user_id", me)
      .gte("updated_at", range.start)
      .lt("updated_at", nextDay(range.end))
      .order("updated_at")
      .range(from, to)
      .abortSignal(AbortSignal.timeout(TIMEOUT)),
  );
  // Listens are optional: a failure here shouldn't hide the recap.
  const listensPromise = paginate<{ listened_on: string }>((from, to) =>
    client
      .from("listens")
      .select("listened_on")
      .eq("user_id", me)
      .gte("listened_on", range.start)
      .lte("listened_on", range.end)
      .order("listened_on")
      .range(from, to)
      .abortSignal(AbortSignal.timeout(TIMEOUT)),
  ).catch(() => [] as { listened_on: string }[]);

  const countPromise = async (table: "track_ratings" | "listens", column: string): Promise<number> => {
    let query = client.from(table).select("id", { count: "exact", head: true }).eq("user_id", me);
    if (bounds) query = query.gte(column, table === "listens" ? bounds.start.slice(0, 10) : bounds.start).lt(column, table === "listens" ? bounds.end.slice(0, 10) : bounds.end);
    const { count } = await query;
    return count ?? 0;
  };

  const peoplePromise = (async () => {
    const { data, error } = await client
      .from("friendships")
      .select("user_id, friend_id, requester:profiles!friendships_user_id_fkey(display_name), recipient:profiles!friendships_friend_id_fkey(display_name)")
      .eq("status", "accepted")
      .or(`user_id.eq.${me},friend_id.eq.${me}`)
      .abortSignal(AbortSignal.timeout(TIMEOUT));
    if (error) throw error;
    return (data ?? []).map((row): HubPerson => {
      const p = (row.user_id === me ? row.recipient : row.requester) as unknown as { display_name: string | null } | null;
      return { id: row.user_id === me ? row.friend_id : row.user_id, name: p?.display_name ?? "Friend", avatar: null };
    });
  })().catch(() => null);

  const [allRatings, trackScores, trackDates, listens, tracksRated, listenCount, people] = await Promise.all([
    ratingsPromise,
    loadTrackScores(client, me),
    trackDatesPromise,
    listensPromise,
    countPromise("track_ratings", "updated_at"),
    countPromise("listens", "listened_on").catch(() => 0),
    peoplePromise,
  ]);

  const { finished: ratings, unfinished } = splitFinished(allRatings, scoredPerAlbum(trackScores));

  let friendsUnavailable = people === null;
  const inScopeAlbumIds = [...new Set(ratings.filter((r) => !bounds || (r.updated_at >= bounds.start && r.updated_at < bounds.end)).map((r) => r.album_id))];
  const topIds = scoredAlbums(ratings, scope).slice(0, TOP_ALBUMS).map((a) => a.album_id);
  // The bars are a bonus: without them the recap still shows covers and scores.
  const loadBars = async (): Promise<Map<string, AlbumBars>> => {
    if (!topIds.length) return new Map();
    const { data, error } = await client
      .from("tracks")
      .select("id, album_id, name, scores:track_ratings(user_id, rating)")
      .in("album_id", topIds)
      .order("track_order")
      .abortSignal(AbortSignal.timeout(TIMEOUT));
    if (error) return new Map();
    const tints = new Map(ratings.map((r) => [r.album_id, coverTint(r.album?.cover_colors)]));
    return albumBars(data as TopTrackRow[], me, (people ?? []).map((p) => p.id), tints);
  };
  const loadFriendRows = async () =>
    people && people.length && inScopeAlbumIds.length
      ? await loadHubRatings(
          client,
          people.map((p) => p.id),
          // Long id lists make the request URL too big; fetch friends' scores whole instead.
          inScopeAlbumIds.length <= 150 ? inScopeAlbumIds : undefined,
        ).catch(() => {
          friendsUnavailable = true;
          return [];
        })
      : [];
  const [friendRows, bars] = await Promise.all([loadFriendRows(), loadBars().catch(() => new Map<string, AlbumBars>())]);

  const years = [...new Set([now.getUTCFullYear(), ...allRatings.map((r) => new Date(r.updated_at).getUTCFullYear())])].sort((a, b) => b - a);

  return {
    ratings,
    unfinished,
    range,
    activityDates: [...trackDates.map((t) => t.updated_at), ...listens.map((l) => l.listened_on)],
    tracksRated,
    listenCount,
    people: people ?? [],
    friendRows,
    bars,
    friendsUnavailable,
    years,
  };
}
