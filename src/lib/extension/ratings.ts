import "server-only";

import type { createAdminClient } from "@/lib/supabase/admin";
import { detailColumns, type ExtensionRatingInput } from "@/lib/extension/ratingInput";
import type { ReplayValue } from "@/lib/types";

type AdminClient = ReturnType<typeof createAdminClient>;

export async function getExtensionTrack(
  admin: AdminClient,
  userId: string,
  spotifyTrackId: string,
  siteOrigin: string,
) {
  const { data: mapping, error: mappingError } = await admin
    .from("spotify_track_mappings")
    .select("track_id, spotify_album_id")
    .eq("spotify_track_id", spotifyTrackId)
    .maybeSingle();
  // A score that couldn't be read must not look like no score.
  if (mappingError) throw mappingError;

  if (!mapping) {
    return { status: "track_missing" as const };
  }

  const [{ data: track, error: trackError }, { data: trackRating, error: ratingError }] = await Promise.all([
    admin
      .from("tracks")
      .select("id, album_id, name, track_order, albums(id, title, artist, cover_image_url)")
      .eq("id", mapping.track_id)
      .maybeSingle(),
    admin
      .from("track_ratings")
      .select("rating, replay_value, notes")
      .eq("track_id", mapping.track_id)
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  if (trackError ?? ratingError) throw trackError ?? ratingError;
  if (!track?.albums) return { status: "track_missing" as const };
  const album = track.albums as unknown as {
    id: string;
    title: string;
    artist: string;
    cover_image_url: string | null;
  };
  const { data: albumRating, error: albumError } = await admin
    .from("ratings")
    .select("overall_rating")
    .eq("album_id", album.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (albumError) throw albumError;

  return {
    status: "ready" as const,
    album: {
      id: album.id,
      title: album.title,
      artist: album.artist,
      coverUrl: album.cover_image_url,
      overallRating:
        albumRating?.overall_rating == null ? null : Number(albumRating.overall_rating),
      archiveUrl: `${siteOrigin}/album/${album.id}`,
      spotifyAlbumId: mapping.spotify_album_id as string,
    },
    track: {
      id: track.id as string,
      name: track.name as string,
      order: Number(track.track_order),
      rating: trackRating?.rating == null ? null : Number(trackRating.rating),
      replayValue: (trackRating?.replay_value as ReplayValue | null) ?? null,
      notes: (trackRating?.notes as string | null) ?? null,
    },
  };
}

/**
 * Changes only what was sent, by the same rules as `saveTrackRating` on the site. "cleared" means
 * there was no score left to add a note or replay value to. This client skips row level security,
 * so every write names the user.
 */
export async function saveExtensionTrackRating(
  admin: AdminClient,
  userId: string,
  spotifyTrackId: string,
  input: ExtensionRatingInput,
): Promise<"saved" | "missing" | "cleared"> {
  const { data: mapping, error: mappingError } = await admin
    .from("spotify_track_mappings")
    .select("track_id")
    .eq("spotify_track_id", spotifyTrackId)
    .maybeSingle();
  if (mappingError) throw mappingError;
  if (!mapping) return "missing";

  if (input.rating === undefined) {
    // An update that finds no row isn't an error, so ask which rows it changed.
    const { data, error } = await admin
      .from("track_ratings")
      .update(detailColumns(input))
      .eq("track_id", mapping.track_id)
      .eq("user_id", userId)
      .select("id");
    if (error) throw error;
    return data.length > 0 ? "saved" : "cleared";
  }

  // On a conflict only the columns given here change.
  const { error } =
    input.rating === null
      ? await admin.from("track_ratings").delete().eq("track_id", mapping.track_id).eq("user_id", userId)
      : await admin
          .from("track_ratings")
          .upsert(
            { track_id: mapping.track_id, user_id: userId, rating: input.rating, ...detailColumns(input) },
            { onConflict: "track_id,user_id" },
          );
  if (error) throw error;
  return "saved";
}
