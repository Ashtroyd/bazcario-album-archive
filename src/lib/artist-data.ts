import type { SupabaseClient } from "@supabase/supabase-js";
import { byNewest, notInArchive, sameArtist, scoredBy } from "./artist";
import { coverTint } from "./coverTint";
import type { LibraryAlbum } from "./library";
import { paginate } from "./paginate";
import { commonest } from "./ratingPatterns";
import { mapSongRatingRows } from "./songRatings";
import type { ArtistRelease, CoverColors } from "./types";

type AlbumRow = {
  id: string; title: string; artist: string; release_year: number | null; genre: string | null;
  cover_image_url: string | null; cover_colors: CoverColors | null; created_at: string; tracks: { id: string; name: string }[];
};
type FollowRow = { id: string; name: string; spotify_artist_id: string | null; apple_artist_id: string | null };
type FriendRow = { album_id: string; profiles: { display_name: string | null } | null };
export type ArtistNewRelease = Pick<ArtistRelease, "id" | "title" | "album_type" | "release_date" | "cover_url">;

export type ArtistSong = { id: string; title: string; album: string | null; cover: string | null; score: number };

export type ArtistPageData = {
  /** The spelling used most in the archive. */
  name: string;
  /** Newest first. `friends` is always null: this page never loads a friend's score. */
  albums: LibraryAlbum[];
  /** Album id to "Scored by Maya and Tom". */
  scoredBy: Map<string, string>;
  /** Your single-song scores, best first. */
  songs: ArtistSong[];
  /** Your follows of this artist, usually one. */
  followIds: string[];
  /** Cached releases that aren't in the archive. Empty unless followed. */
  releases: ArtistNewRelease[];
};

const MAX_RELEASES = 6;
const signal = () => AbortSignal.timeout(8000);

/** Everything the archive holds by one artist, or null when that's nothing. Throws if it can't be read. */
export async function loadArtist(client: SupabaseClient, me: string, name: string): Promise<ArtistPageData | null> {
  const matches = sameArtist(name);

  const loadFriendIds = async () => {
    const { data, error } = await client.from("friendships").select("user_id, friend_id")
      .or(`user_id.eq.${me},friend_id.eq.${me}`).eq("status", "accepted").abortSignal(signal());
    if (error) throw error;
    return [...new Set(data.map((f) => (f.user_id === me ? f.friend_id : f.user_id) as string))];
  };
  const [everyAlbum, songRows, everyFollow, friendIds] = await Promise.all([
    paginate<AlbumRow>((from, to) =>
      client.from("albums")
        .select("id, title, artist, release_year, genre, cover_image_url, cover_colors, created_at, tracks(id, name)")
        .order("id").order("track_order", { referencedTable: "tracks" }).range(from, to).abortSignal(signal())),
    // Not getMySongRatings: it hides errors, which would look like "nothing by them".
    paginate<Parameters<typeof mapSongRatingRows>[0][number]>((from, to) =>
      client.from("song_ratings").select("*, song:songs(*)")
        .eq("user_id", me).order("id").range(from, to).abortSignal(signal())),
    paginate<FollowRow>((from, to) =>
      client.from("followed_artists").select("id, name, spotify_artist_id, apple_artist_id")
        .eq("user_id", me).order("id").range(from, to).abortSignal(signal())),
    loadFriendIds(),
  ]);

  const rows = everyAlbum.filter((a) => matches(a.artist));
  const songs = mapSongRatingRows(songRows).filter((s) => matches(s.artist));
  const follows = everyFollow.filter((f) => matches(f.name));
  if (!rows.length && !songs.length && !follows.length) return null;

  const ids = rows.map((a) => a.id);
  const [overalls, scores, friends, releases] = await Promise.all([
    ids.length
      ? paginate<{ album_id: string; overall_rating: number | string | null; updated_at: string }>((from, to) =>
          client.from("ratings").select("album_id, overall_rating, updated_at")
            .eq("user_id", me).in("album_id", ids).order("id").range(from, to).abortSignal(signal()))
      : [],
    ids.length
      ? paginate<{ track_id: string; rating: number | string }>((from, to) =>
          client.from("track_ratings").select("track_id, rating, track:tracks!inner(album_id)")
            .eq("user_id", me).in("track.album_id", ids).not("rating", "is", null).order("id").range(from, to).abortSignal(signal()))
      : [],
    // Names only. Their scores stay in the database: you may not have scored the album yet.
    ids.length && friendIds.length
      ? paginate<FriendRow>((from, to) =>
          client.from("ratings").select("album_id, profiles(display_name)")
            .in("user_id", friendIds).in("album_id", ids).not("overall_rating", "is", null).order("id").range(from, to).abortSignal(signal()))
      : [],
    loadReleases(client, follows),
  ]);

  const mine = new Map(overalls.map((r) => [r.album_id, r]));
  const score = new Map(scores.map((s) => [s.track_id, Number(s.rating)]));
  const albums = rows.map((a): LibraryAlbum => {
    const { hue, strength } = coverTint(a.cover_colors);
    const row = mine.get(a.id);
    return {
      id: a.id, title: a.title, artist: a.artist, year: a.release_year, genre: a.genre, cover: a.cover_image_url,
      hue, tint: strength, addedAt: a.created_at,
      tracks: a.tracks.map((t) => ({ id: t.id, name: t.name, score: score.get(t.id) ?? null, friends: null })),
      mine: row ? { score: row.overall_rating == null ? null : Number(row.overall_rating), at: row.updated_at } : null,
      friends: null,
      apart: null,
    };
  }).sort(byNewest);

  const spellings = [rows.map((a) => a.artist), songs.map((s) => s.artist), follows.map((f) => f.name)].find((list) => list.length)!;
  return {
    name: commonest(spellings.map((s) => s.trim())),
    albums,
    scoredBy: new Map([...Map.groupBy(friends, (f) => f.album_id)].map(([id, list]) => [id, scoredBy(list.map((f) => f.profiles?.display_name ?? null))!])),
    songs: songs
      .map((s) => ({ id: s.id, title: s.title, album: s.album_title, cover: s.cover_image_url, score: s.my_rating.rating }))
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "en")),
    followIds: follows.map((f) => f.id),
    releases: notInArchive(releases, rows.map((a) => a.title)).slice(0, MAX_RELEASES),
  };
}

async function loadReleases(client: SupabaseClient, follows: FollowRow[]): Promise<ArtistNewRelease[]> {
  const spotify = follows.flatMap((f) => f.spotify_artist_id ?? []);
  const apple = follows.flatMap((f) => f.apple_artist_id ?? []);
  const filters = [
    spotify.length ? `spotify_artist_id.in.(${spotify.join(",")})` : "",
    apple.length ? `apple_artist_id.in.(${apple.join(",")})` : "",
  ].filter(Boolean);
  if (!filters.length) return [];
  const { data, error } = await client.from("artist_releases").select("id, title, album_type, release_date, cover_url")
    .or(filters.join(",")).order("release_date", { ascending: false, nullsFirst: false }).order("id").limit(200).abortSignal(signal());
  if (error) throw error;
  return data;
}
