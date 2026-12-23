import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingFromDatabase, toSentItems, type SentItem, type SentRow } from "./album-sends";
import { paginate } from "./paginate";

/**
 * Albums friends have sent this person, newest first, in one round trip.
 * The database leaves out dismissed ones and people who are no longer friends.
 * An empty list if the table isn't there yet.
 */
export async function loadSentToMe(client: SupabaseClient, me: string, seenTs: number): Promise<SentItem[]> {
  try {
    const rows = await paginate<SentRow>((from, to) =>
      client
        .from("album_sends")
        .select(
          "id, note, created_at, sender:profiles!album_sends_sender_id_fkey(id, display_name, avatar_url), album:albums(id, title, artist, cover_image_url, queue:album_listening_queue(status), tracks(scores:track_ratings(rating)))",
        )
        .eq("recipient_id", me)
        // Friends' scores are readable too, so ask for this person's only.
        .eq("album.queue.user_id", me)
        .eq("album.tracks.scores.user_id", me)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    );
    return toSentItems(rows, seenTs);
  } catch (error) {
    if (!isMissingFromDatabase(error as { code?: string })) console.error("Loading sent albums failed", error);
    return [];
  }
}

export async function countNewSends(client: SupabaseClient, me: string, since: string): Promise<number> {
  const { count, error } = await client
    .from("album_sends")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", me)
    .gt("created_at", since);
  return error ? 0 : count ?? 0;
}
