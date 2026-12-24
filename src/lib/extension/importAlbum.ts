import "server-only";

import { unstable_cache } from "next/cache";
import type { createAdminClient } from "@/lib/supabase/admin";
import { matchTracks, sameAlbumName } from "@/lib/albumMatch";
import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";
import { paginate } from "@/lib/paginate";
import { extractColors } from "@/lib/palette";
import { getSpotifyAlbum, SpotifyRateLimitError, type SpotifyAlbumDetails } from "@/lib/spotify";

type AdminClient = ReturnType<typeof createAdminClient>;

type ArchiveTrack = { id: string; name: string; track_order: number; duration_ms?: number | null };
/** `pairs` holds, for each Spotify track in order, its archive track, or null for a bonus track. */
type LinkedAlbum = { id: string; pairs: (ArchiveTrack | null)[] };

const inOrder = (tracks: ArchiveTrack[]) => [...tracks].sort((a, b) => a.track_order - b.track_order);

/** The archive's copy of this album, if it has one. */
async function findExistingAlbum(
  admin: AdminClient,
  userId: string,
  spotify: SpotifyAlbumDetails,
): Promise<LinkedAlbum | null> {
  const albums = await paginate<{ id: string; title: string; artist: string }>((from, to) =>
    admin.from("albums").select("id, title, artist").order("created_at").order("id").range(from, to),
  );
  const named = albums.filter((album) => sameAlbumName(album, spotify)).slice(0, 20);
  if (named.length === 0) return null;

  const { data, error } = await admin
    .from("tracks")
    .select("id, name, track_order, duration_ms, album_id")
    .in("album_id", named.map((album) => album.id));
  if (error) throw error;
  const tracks = (data ?? []) as (ArchiveTrack & { album_id: string })[];
  const matches = named.flatMap((album) => {
    const own = inOrder(tracks.filter((track) => track.album_id === album.id));
    const matched = matchTracks(own.map((track) => ({ name: track.name, durationMs: track.duration_ms })), spotify.tracks);
    return matched ? [{ id: album.id, pairs: matched.map((index) => (index === null ? null : own[index])) }] : [];
  });
  if (matches.length === 0) {
    // Public track names only: without them there's no telling why an album wasn't recognised.
    console.warn("Spotify album not matched", spotify.id, JSON.stringify(spotify.tracks.map((track) => track.name)));
  }
  if (matches.length < 2) return matches[0] ?? null;

  // The album was added more than once: use the copy this listener has scored, else the oldest.
  const { data: rated, error: ratedError } = await admin
    .from("ratings")
    .select("album_id")
    .eq("user_id", userId)
    .in("album_id", matches.map((album) => album.id));
  if (ratedError) throw ratedError;
  const mine = new Set((rated ?? []).map((row) => row.album_id as string));
  return matches.find((album) => mine.has(album.id)) ?? matches[0];
}

async function createAlbumFromSpotify(
  admin: AdminClient,
  userId: string,
  spotify: SpotifyAlbumDetails,
): Promise<LinkedAlbum> {
  const year = Number(spotify.releaseDate.slice(0, 4));
  const coverUrl = normalizeTrustedCoverUrl(spotify.imageUrl);
  const { data: album, error: albumError } = await admin
    .from("albums")
    .insert({
      title: spotify.name,
      artist: spotify.artists.join(", "),
      release_year: Number.isFinite(year) ? year : null,
      genre: null,
      cover_image_url: coverUrl,
      created_by: userId,
    })
    .select("id")
    .single();
  if (albumError || !album) throw albumError ?? new Error("Could not create album");

  const { data: tracks, error: tracksError } = await admin
    .from("tracks")
    .insert(
      spotify.tracks.map((track, index) => ({
        album_id: album.id,
        name: track.name,
        duration_ms: track.durationMs,
        track_order: index + 1,
      })),
    )
    .select("id, name, track_order")
    .order("track_order");
  if (tracksError || !tracks) throw tracksError ?? new Error("Could not create tracks");

  if (coverUrl) {
    const colors = await extractColors(coverUrl);
    if (colors) {
      await admin.from("albums").update({ cover_colors: colors }).eq("id", album.id);
    }
  }

  return { id: album.id as string, pairs: inOrder(tracks as ArchiveTrack[]) };
}

/** Links the Spotify album and its tracks. Returns the album it is linked to. */
async function saveMappings(
  admin: AdminClient,
  album: LinkedAlbum,
  spotify: SpotifyAlbumDetails,
): Promise<string> {
  const { error: albumMapError } = await admin.from("spotify_album_mappings").insert({
    spotify_album_id: spotify.id,
    album_id: album.id,
    spotify_url: spotify.spotifyUrl,
  });
  if (albumMapError?.code === "23505") {
    // Someone else has just linked it. If they chose another copy, theirs stands.
    const { data, error } = await admin
      .from("spotify_album_mappings")
      .select("album_id")
      .eq("spotify_album_id", spotify.id)
      .single();
    if (error) throw error;
    if (data.album_id !== album.id) return data.album_id as string;
  } else if (albumMapError) {
    throw albumMapError;
  }

  const rows = spotify.tracks.flatMap((track, index) => {
    const own = album.pairs[index];
    return own
      ? [{
          spotify_track_id: track.id,
          track_id: own.id,
          spotify_album_id: spotify.id,
          disc_number: track.discNumber,
          track_number: track.trackNumber,
        }]
      : [];
  });
  const { error: trackMapError } = await admin
    .from("spotify_track_mappings")
    .upsert(rows, { onConflict: "spotify_track_id", ignoreDuplicates: true });
  if (trackMapError) {
    // An album linked without its tracks would never be tried again. Only the link is removed.
    if (!albumMapError) {
      await admin.from("spotify_album_mappings").delete().eq("spotify_album_id", spotify.id);
    }
    throw trackMapError;
  }
  return album.id;
}

// The panel asks again whenever Spotify comes to the front, and Spotify limits requests hard.
const cachedSpotifyAlbum = unstable_cache(getSpotifyAlbum, ["extension-spotify-album"], { revalidate: 86400 });
const LOOKUP_TIMEOUT_MS = 6000;
const LOOKUP_PAUSE_MS = 10 * 60 * 1000;
let lookupsPausedUntil = 0;

async function lookUpSpotifyAlbum(spotifyAlbumId: string): Promise<SpotifyAlbumDetails | null> {
  if (Date.now() < lookupsPausedUntil) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      cachedSpotifyAlbum(spotifyAlbumId),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Spotify took too long")), LOOKUP_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    if (error instanceof SpotifyRateLimitError) lookupsPausedUntil = Date.now() + LOOKUP_PAUSE_MS;
    console.error("Spotify album lookup failed", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Links a Spotify album to the copy already in the archive. Never adds an album. */
export async function linkExistingAlbum(
  admin: AdminClient,
  userId: string,
  spotifyAlbumId: string,
): Promise<boolean> {
  const spotify = await lookUpSpotifyAlbum(spotifyAlbumId);
  const existing = spotify && (await findExistingAlbum(admin, userId, spotify));
  if (!existing) return false;
  await saveMappings(admin, existing, spotify);
  return true;
}

export async function importSpotifyAlbum(
  admin: AdminClient,
  userId: string,
  spotifyAlbumId: string,
) {
  const { data: existingMapping, error } = await admin
    .from("spotify_album_mappings")
    .select("album_id")
    .eq("spotify_album_id", spotifyAlbumId)
    .maybeSingle();
  if (error) throw error;
  if (existingMapping) return { albumId: existingMapping.album_id as string, created: false };

  const spotify = await getSpotifyAlbum(spotifyAlbumId);
  const existing = await findExistingAlbum(admin, userId, spotify);
  const album = existing ?? (await createAlbumFromSpotify(admin, userId, spotify));
  return { albumId: await saveMappings(admin, album, spotify), created: !existing };
}
