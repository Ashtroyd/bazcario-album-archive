import { authenticateExtensionRequest } from "@/lib/extension/auth";
import {
  extensionJson,
  extensionOptions,
  extensionUnauthorized,
  isSpotifyId,
} from "@/lib/extension/http";
import { linkExistingAlbum } from "@/lib/extension/importAlbum";
import { getExtensionTrack } from "@/lib/extension/ratings";

export function OPTIONS() {
  return extensionOptions();
}

export async function GET(request: Request) {
  const auth = await authenticateExtensionRequest(request);
  if (!auth) return extensionUnauthorized();

  const url = new URL(request.url);
  const spotifyTrackId = url.searchParams.get("spotifyTrackId");
  const spotifyAlbumId = url.searchParams.get("spotifyAlbumId");
  if (!isSpotifyId(spotifyTrackId) || !isSpotifyId(spotifyAlbumId)) {
    return extensionJson({ error: "Valid Spotify track and album IDs are required." }, { status: 400 });
  }

  try {
    const readTrack = () => getExtensionTrack(auth.admin, auth.userId, spotifyTrackId, url.origin);
    const result = await readTrack();
    if (result.status === "track_missing") {
      const { data: albumMapping, error } = await auth.admin
        .from("spotify_album_mappings")
        .select("album_id")
        .eq("spotify_album_id", spotifyAlbumId)
        .maybeSingle();
      if (error) throw error;
      if (albumMapping) return extensionJson({ status: "track_missing" });
      // The album may be here already, added by hand and never linked to Spotify.
      const linked = await linkExistingAlbum(auth.admin, auth.userId, spotifyAlbumId);
      return extensionJson(linked ? await readTrack() : { status: "album_missing" });
    }
    return extensionJson(result);
  } catch (error) {
    console.error("Spicetify track read failed", error);
    return extensionJson({ error: "Album Archive could not load this track." }, { status: 500 });
  }
}
