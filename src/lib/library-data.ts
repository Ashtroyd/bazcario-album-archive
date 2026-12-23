import type { SupabaseClient } from "@supabase/supabase-js";
import { shortNames } from "./albumStory";
import { coverTint } from "./coverTint";
import type { LibraryAlbum } from "./library";
import { paginate } from "./paginate";
import type { CoverColors } from "./types";

type AlbumRow = {
  id: string; title: string; artist: string; release_year: number | null; genre: string | null;
  cover_image_url: string | null; cover_colors: CoverColors | null; created_at: string; tracks: { id: string; name: string }[];
};
type OverallRow = { album_id: string; user_id: string; overall_rating: number | string | null; updated_at: string; profiles: { display_name: string | null } | null };
type ScoreRow = { user_id: string; track_id: string; rating: number | string };

const signal = () => AbortSignal.timeout(8000);
const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

/** Every album with your scores and your friends' verdict. The browser does the sorting and filtering. */
export async function loadLibrary(client: SupabaseClient, me: string): Promise<LibraryAlbum[]> {
  const overalls = (users: string[]) =>
    paginate<OverallRow>((from, to) =>
      client.from("ratings").select("album_id, user_id, overall_rating, updated_at, profiles(display_name)")
        .in("user_id", users).order("id").range(from, to).abortSignal(signal()));
  const scores = (users: string[]) =>
    paginate<ScoreRow>((from, to) =>
      client.from("track_ratings").select("user_id, track_id, rating")
        .in("user_id", users).order("id").range(from, to).abortSignal(signal()));
  const fromFriends = async (): Promise<[OverallRow[], ScoreRow[]]> => {
    const { data, error } = await client.from("friendships").select("user_id, friend_id")
      .or(`user_id.eq.${me},friend_id.eq.${me}`).eq("status", "accepted");
    if (error) throw error;
    const ids = [...new Set(data.map((f) => (f.user_id === me ? f.friend_id : f.user_id) as string))];
    return ids.length ? Promise.all([overalls(ids), scores(ids)]) : [[], []];
  };

  const [albums, myOveralls, myScores, [friendOveralls, friendScores]] = await Promise.all([
    paginate<AlbumRow>((from, to) =>
      client.from("albums")
        .select("id, title, artist, release_year, genre, cover_image_url, cover_colors, created_at, tracks(id, name)")
        .order("id").order("track_order", { referencedTable: "tracks" }).range(from, to).abortSignal(signal())),
    overalls([me]),
    scores([me]),
    fromFriends(),
  ]);

  const mine = new Map(myOveralls.map((r) => [r.album_id, r]));
  const score = new Map(myScores.map((s) => [s.track_id, Number(s.rating)]));
  const theirs = Map.groupBy(friendScores, (s) => s.track_id);
  const friendHas = new Set(friendScores.map((s) => `${s.user_id} ${s.track_id}`));
  const byAlbum = Map.groupBy(friendOveralls.filter((r) => r.overall_rating != null), (r) => r.album_id);

  return albums.map((a) => {
    const own = a.tracks.map((t) => score.get(t.id) ?? null);
    const row = mine.get(a.id);
    const myOverall = row?.overall_rating != null ? Number(row.overall_rating) : null;

    const everyone = byAlbum.get(a.id) ?? [];
    const finished = everyone.filter((r) => a.tracks.length > 0 && a.tracks.every((t) => friendHas.has(`${r.user_id} ${t.id}`)));
    const counted = finished.length ? finished : everyone;
    const verdicts = finished.map((r) => Number(r.overall_rating));
    if (myOverall != null && own.length > 0 && own.every((s) => s != null)) verdicts.push(myOverall);

    const { hue, strength } = coverTint(a.cover_colors);
    return {
      id: a.id, title: a.title, artist: a.artist, year: a.release_year, genre: a.genre, cover: a.cover_image_url,
      hue, tint: strength, addedAt: a.created_at,
      tracks: a.tracks.map((t, i) => {
        const heard = own[i] == null ? undefined : theirs.get(t.id);
        return { id: t.id, name: t.name, score: own[i], friends: heard ? mean(heard.map((s) => Number(s.rating))) : null };
      }),
      mine: row ? { score: myOverall, at: row.updated_at } : null,
      friends: counted.length
        ? {
            score: mean(counted.map((r) => Number(r.overall_rating))),
            who: counted.length === 1 ? shortNames([counted[0].profiles?.display_name?.trim() || "A friend"])[0] : `${counted.length} friends`,
            finished: finished.length > 0,
            at: everyone.map((r) => r.updated_at).sort().at(-1)!,
          }
        : null,
      apart: verdicts.length > 1 ? Math.max(...verdicts) - Math.min(...verdicts) : null,
    };
  });
}
