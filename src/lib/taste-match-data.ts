import type { SupabaseClient } from "@supabase/supabase-js";
import { paginate } from "./paginate";
import type { SharedTrack } from "./tasteMatch";

type Row = {
  track_id: string;
  rating: number | string;
  track: { album_id: string; album: { title: string } | null } | null;
};

/** The tracks two people have both scored. Nothing else about the friend's scores leaves here. */
export async function loadSharedTracks(client: SupabaseClient, myId: string, friendId: string): Promise<SharedTrack[]> {
  const load = (userId: string) =>
    paginate<Row>((from, to) =>
      client
        .from("track_ratings")
        .select("track_id, rating, track:tracks!inner(album_id, album:albums!inner(title))")
        .eq("user_id", userId)
        .order("id")
        .range(from, to)
        .abortSignal(AbortSignal.timeout(8000)),
    );
  const [mine, theirs] = await Promise.all([load(myId), load(friendId)]);
  const friendScores = new Map(theirs.map((r) => [r.track_id, Number(r.rating)]));
  return mine.flatMap((r) => {
    const score = friendScores.get(r.track_id);
    if (score == null || !r.track) return [];
    return [{ albumId: r.track.album_id, albumTitle: r.track.album?.title ?? "", mine: Number(r.rating), theirs: score }];
  });
}
