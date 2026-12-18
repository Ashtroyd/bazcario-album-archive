"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getAppleSong, sameSong } from "@/lib/appleMusic";
import { getSpotifyTrack } from "@/lib/spotify";
import type { ReplayValue } from "@/lib/types";

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
const APPLE_ID = /^[0-9]{1,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REPLAY_VALUES = new Set<ReplayValue>(["Low", "Medium", "High", "Very High"]);

export type SaveSongRatingInput = {
  /** Set for a song already in the catalog: no lookup needed. */
  songId?: string | null;
  /** Apple Music track id, for a new song found in search. */
  appleTrackId?: string | null;
  /** Spotify track id, kept for older songs and the Spotify extension. */
  spotifyTrackId?: string | null;
  rating: number;
  replayValue: ReplayValue | null;
  notes: string | null;
};

export type RestoreSongRatingInput = {
  songId: string;
  rating: number;
  replayValue: ReplayValue | null;
  notes: string | null;
};

type Admin = ReturnType<typeof createAdminClient>;
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Find or create the catalog row for an Apple Music track. */
async function songIdForApple(admin: Admin, appleTrackId: string, userId: string): Promise<string> {
  const { data: byId } = await admin
    .from("songs")
    .select("id")
    .eq("apple_track_id", appleTrackId)
    .maybeSingle();
  if (byId?.id) return byId.id as string;

  const track = await getAppleSong(appleTrackId);
  if (!track) throw new Error("Apple Music track not found");

  // Reuse a song already saved from Spotify (same title and artist) instead of duplicating it.
  const { data: candidates } = await admin
    .from("songs")
    .select("id, title, artist, apple_track_id")
    .ilike("artist", escapeLike(track.artist))
    .is("apple_track_id", null)
    .limit(50);
  const same = (candidates ?? []).find((row) => sameSong(row as { title: string; artist: string }, track));
  if (same) {
    await admin
      .from("songs")
      .update({ apple_track_id: track.id, apple_url: track.appleUrl })
      .eq("id", same.id)
      .is("apple_track_id", null);
    return same.id as string;
  }

  const { data: inserted, error } = await admin
    .from("songs")
    .upsert(
      {
        apple_track_id: track.id,
        apple_url: track.appleUrl,
        title: track.title,
        artist: track.artist,
        album_title: track.albumTitle,
        cover_image_url: track.coverUrl,
        release_date: track.releaseDate,
        duration_ms: track.durationMs,
        created_by: userId,
      },
      { onConflict: "apple_track_id", ignoreDuplicates: true },
    )
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (inserted?.id) return inserted.id as string;
  const { data: existing } = await admin
    .from("songs")
    .select("id")
    .eq("apple_track_id", track.id)
    .single();
  if (!existing?.id) throw new Error("Song catalog insert failed");
  return existing.id as string;
}

/** Find or create the catalog row for a Spotify track (older songs). */
async function songIdForSpotify(admin: Admin, spotifyTrackId: string, userId: string): Promise<string> {
  const { data: byId } = await admin
    .from("songs")
    .select("id")
    .eq("spotify_track_id", spotifyTrackId)
    .maybeSingle();
  if (byId?.id) return byId.id as string;

  const track = await getSpotifyTrack(spotifyTrackId);
  const { data: song, error } = await admin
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
  if (song?.id) return song.id as string;
  const { data: existing } = await admin
    .from("songs")
    .select("id")
    .eq("spotify_track_id", track.id)
    .single();
  if (!existing?.id) throw new Error("Song catalog insert failed");
  return existing.id as string;
}

export async function saveSongRating(
  input: SaveSongRatingInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to save this song." };

  const rating = Number(input.rating);
  const notes = input.notes?.trim() || null;
  const songIdInput = input.songId || null;
  const appleTrackId = input.appleTrackId || null;
  const spotifyTrackId = input.spotifyTrackId || null;
  if (songIdInput && !UUID.test(songIdInput)) {
    return { ok: false, error: "This song is invalid." };
  }
  if (!songIdInput && appleTrackId && !APPLE_ID.test(appleTrackId)) {
    return { ok: false, error: "This Apple Music song is invalid." };
  }
  if (!songIdInput && !appleTrackId && (!spotifyTrackId || !SPOTIFY_ID.test(spotifyTrackId))) {
    return { ok: false, error: "This song is invalid." };
  }
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
    return { ok: false, error: "Use a score from 0 to 10." };
  }
  if (input.replayValue !== null && !REPLAY_VALUES.has(input.replayValue)) {
    return { ok: false, error: "Choose a valid replay value." };
  }
  if (notes && notes.length > 1000) {
    return { ok: false, error: "Keep the listening note under 1,000 characters." };
  }

  try {
    let songId: string;
    if (songIdInput) {
      const { data: existing } = await supabase.from("songs").select("id").eq("id", songIdInput).maybeSingle();
      if (!existing?.id) return { ok: false, error: "This song is no longer in the catalog." };
      songId = existing.id as string;
    } else {
      const admin = createAdminClient();
      songId = appleTrackId
        ? await songIdForApple(admin, appleTrackId, user.id)
        : await songIdForSpotify(admin, spotifyTrackId as string, user.id);
    }

    const { error: ratingError } = await supabase.from("song_ratings").upsert(
      {
        song_id: songId,
        user_id: user.id,
        rating: Math.round(rating * 100) / 100,
        replay_value: input.replayValue,
        notes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "song_id,user_id" },
    );
    if (ratingError) throw ratingError;

    revalidatePath("/songs");
    return { ok: true };
  } catch (error) {
    console.error("Standalone song rating save failed", error);
    return { ok: false, error: "Could not save this song rating." };
  }
}

export async function deleteSongRating(
  songId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to remove this rating." };

  const { data, error } = await supabase
    .from("song_ratings")
    .delete()
    .eq("song_id", songId)
    .eq("user_id", user.id)
    .select("song_id")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not remove this rating." };
  if (!data) return { ok: false, error: "This rating was already removed." };

  revalidatePath("/songs");
  return { ok: true };
}

/** Restore a just-deleted rating without needing another Spotify lookup. */
export async function restoreSongRating(
  input: RestoreSongRatingInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to restore this rating." };

  const rating = Number(input.rating);
  const notes = input.notes?.trim() || null;
  if (!input.songId) return { ok: false, error: "This song could not be restored." };
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) {
    return { ok: false, error: "The previous score could not be restored." };
  }
  if (input.replayValue !== null && !REPLAY_VALUES.has(input.replayValue)) {
    return { ok: false, error: "The previous replay value could not be restored." };
  }
  if (notes && notes.length > 1000) {
    return { ok: false, error: "The previous note could not be restored." };
  }

  const { error } = await supabase.from("song_ratings").upsert(
    {
      song_id: input.songId,
      user_id: user.id,
      rating: Math.round(rating * 100) / 100,
      replay_value: input.replayValue,
      notes,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "song_id,user_id" },
  );
  if (error) return { ok: false, error: "Could not restore this rating." };

  revalidatePath("/songs");
  return { ok: true };
}
