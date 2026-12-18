import type { AppleSong } from "@/lib/appleMusic";
import type { ReplayValue, SongWithMyRating } from "@/lib/types";

/** A song search result from Apple Music. */
export type SearchSong = AppleSong;

export type EditableSong = {
  songId: string | null;
  /** Stable key for React and element ids, e.g. "apple-123" or "spotify-abc". */
  trackKey: string;
  appleTrackId: string | null;
  spotifyTrackId: string | null;
  title: string;
  artist: string;
  albumTitle: string | null;
  coverUrl: string | null;
  listenUrl: string | null;
  listenLabel: "Apple Music" | "Spotify" | null;
  rating: number | null;
  replayValue: ReplayValue | null;
  notes: string | null;
};

export type RemovedSong = {
  song: EditableSong;
  index: number;
};

export type RemovalNotice =
  | { kind: "removed"; removed: RemovedSong }
  | { kind: "restored"; title: string }
  | { kind: "error"; message: string };

export const REPLAY_VALUES: ReplayValue[] = ["Low", "Medium", "High", "Very High"];

export function fromRating(item: SongWithMyRating): EditableSong {
  return {
    songId: item.id,
    trackKey: `song-${item.id}`,
    appleTrackId: item.apple_track_id,
    spotifyTrackId: item.spotify_track_id,
    title: item.title,
    artist: item.artist,
    albumTitle: item.album_title,
    coverUrl: item.cover_image_url,
    listenUrl: item.apple_url ?? item.spotify_url,
    listenLabel: item.apple_url ? "Apple Music" : item.spotify_url ? "Spotify" : null,
    rating: Number(item.my_rating.rating),
    replayValue: item.my_rating.replay_value,
    notes: item.my_rating.notes,
  };
}

export function fromSearch(item: SearchSong): EditableSong {
  return {
    songId: null,
    trackKey: `apple-${item.id}`,
    appleTrackId: item.id,
    spotifyTrackId: null,
    title: item.title,
    artist: item.artist,
    albumTitle: item.albumTitle,
    coverUrl: item.coverUrl,
    listenUrl: item.appleUrl,
    listenLabel: item.appleUrl ? "Apple Music" : null,
    rating: null,
    replayValue: null,
    notes: null,
  };
}
