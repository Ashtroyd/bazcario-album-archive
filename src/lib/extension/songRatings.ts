import "server-only";

import type { createAdminClient } from "@/lib/supabase/admin";
import { sameSong } from "@/lib/appleMusic";
import { getSpotifyTrack } from "@/lib/spotify";
import type { ReplayValue } from "@/lib/types";
import { detailColumns, type ExtensionRatingInput } from "@/lib/extension/ratingInput";

type AdminClient = ReturnType<typeof createAdminClient>;
type SpotifyTrack = Awaited<ReturnType<typeof getSpotifyTrack>>;

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Link a song first saved from Apple Music (same title and artist) instead of duplicating it. */
async function reuseAppleSong(admin: AdminClient, track: SpotifyTrack): Promise<string | null> {
  const { data: candidates, error } = await admin
    .from("songs")
    .select("id, title, artist")
    .ilike("artist", escapeLike(track.artist))
    .is("spotify_track_id", null)
    .limit(50);
  if (error) throw error;
  const same = (candidates ?? []).find((row) => sameSong(row as { title: string; artist: string }, track));
  if (!same) return null;
  const { data: linked, error: linkError } = await admin
    .from("songs")
    .update({ spotify_track_id: track.id, spotify_album_id: track.albumId, spotify_url: track.spotifyUrl })
    .eq("id", same.id)
    .is("spotify_track_id", null)
    .select("id")
    .maybeSingle();
  // 23505: someone else has just added this song, so the upsert below finds it.
  if (linkError && linkError.code !== "23505") throw linkError;
  return linked?.id ? String(linked.id) : null;
}

export async function getExtensionSongRating(
  admin: AdminClient,
  userId: string,
  spotifyTrackId: string,
) {
  const { data: song, error: songError } = await admin
    .from("songs")
    .select("id, spotify_track_id, title, artist, album_title, cover_image_url, spotify_url")
    .eq("spotify_track_id", spotifyTrackId)
    .maybeSingle();
  // A score that couldn't be read must not look like no score.
  if (songError) throw songError;
  if (!song) return { status: "song_missing" as const };

  const { data: rating, error: ratingError } = await admin
    .from("song_ratings")
    .select("rating, replay_value, notes")
    .eq("song_id", song.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (ratingError) throw ratingError;

  return {
    status: "ready" as const,
    song: {
      id: song.id as string,
      spotifyTrackId: song.spotify_track_id as string,
      title: song.title as string,
      artist: song.artist as string,
      albumTitle: (song.album_title as string | null) ?? null,
      coverUrl: (song.cover_image_url as string | null) ?? null,
      spotifyUrl: (song.spotify_url as string | null) ?? null,
      rating: rating?.rating == null ? null : Number(rating.rating),
      replayValue: (rating?.replay_value as ReplayValue | null) ?? null,
      notes: (rating?.notes as string | null) ?? null,
    },
  };
}

/** As `saveExtensionTrackRating`. Only a score adds a song that isn't here yet. */
export async function saveExtensionSongRating(
  admin: AdminClient,
  userId: string,
  spotifyTrackId: string,
  input: ExtensionRatingInput,
) {
  const existing = await getExtensionSongRating(admin, userId, spotifyTrackId);
  if (input.rating === undefined) {
    if (existing.status === "song_missing") return { status: "cleared" as const };
    const { data, error } = await admin
      .from("song_ratings")
      .update({ ...detailColumns(input), updated_at: new Date().toISOString() })
      .eq("song_id", existing.song.id)
      .eq("user_id", userId)
      .select("song_id");
    if (error) throw error;
    return data.length > 0 ? getExtensionSongRating(admin, userId, spotifyTrackId) : { status: "cleared" as const };
  }
  if (input.rating === null) {
    if (existing.status === "song_missing") return existing;
    const { error } = await admin
      .from("song_ratings")
      .delete()
      .eq("song_id", existing.song.id)
      .eq("user_id", userId);
    if (error) throw error;
    return getExtensionSongRating(admin, userId, spotifyTrackId);
  }

  let songId = existing.status === "ready" ? existing.song.id : null;
  const track = songId ? null : await getSpotifyTrack(spotifyTrackId);
  if (track) songId = await reuseAppleSong(admin, track);
  if (!songId && track) {
    const { data: created, error } = await admin
      .from("songs")
      .upsert(
        {
          spotify_track_id: track.id,
          spotify_album_id: track.albumId,
          title: track.title,
          artist: track.artist,
          album_title: track.albumTitle,
          cover_image_url: track.coverUrl,
          spotify_url: track.spotifyUrl,
          release_date: track.releaseDate,
          duration_ms: track.durationMs,
          created_by: userId,
        },
        { onConflict: "spotify_track_id", ignoreDuplicates: true },
      )
      .select("id")
      .maybeSingle();
    if (error) throw error;
    songId = created?.id ? String(created.id) : null;
    if (!songId) {
      const { data: matched, error: matchError } = await admin
        .from("songs")
        .select("id")
        .eq("spotify_track_id", spotifyTrackId)
        .single();
      if (matchError || !matched) throw matchError ?? new Error("Song catalog lookup failed");
      songId = matched.id as string;
    }
  }

  const { error } = await admin.from("song_ratings").upsert(
    {
      song_id: songId,
      user_id: userId,
      rating: input.rating,
      ...detailColumns(input),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "song_id,user_id" },
  );
  if (error) throw error;

  return getExtensionSongRating(admin, userId, spotifyTrackId);
}
