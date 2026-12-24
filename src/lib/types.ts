// Domain types mirroring the Postgres schema (supabase/migrations/0001_init.sql).

export type Visibility = "friends" | "public" | "private";
export type ReplayValue = "Low" | "Medium" | "High" | "Very High";
export type FriendStatus = "pending" | "accepted";
export type CommentTarget = "album" | "track" | "rating";

/** Cover-art-derived palette used to tint the album page. */
export type CoverColors = { bg: string; accent: string; text: string };

export const REPLAY_VALUES: ReplayValue[] = [
  "Low",
  "Medium",
  "High",
  "Very High",
];

/** The profile details pages use. Your own email comes from `getUser`. */
export interface Profile {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  visibility: Visibility;
  /** Keep ratings and listens out of friends' feeds and notifications. */
  hide_activity?: boolean;
  /** Let friends see the track playing in Spotify (needs the extension). */
  share_listening?: boolean;
  created_at: string;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  release_year: number | null;
  genre: string | null;
  cover_image_url: string | null;
  cover_colors: CoverColors | null;
  /** Who added it, not an owner. Null once that person's account is deleted. */
  created_by: string | null;
  created_at: string;
}

export interface Track {
  id: string;
  album_id: string;
  name: string;
  track_order: number;
  /** Length in ms, when known (Apple Music or Spotify). */
  duration_ms: number | null;
}

export interface Rating {
  id: string;
  album_id: string;
  user_id: string;
  /** Auto-computed average of the user's track ratings (DB trigger). */
  overall_rating: number | null;
  first_listen_date: string | null;
  favorite_track_id: string | null;
  least_favorite_track_id: string | null;
  notes: string | null;
}

export interface TrackRating {
  id: string;
  track_id: string;
  user_id: string;
  rating: number;
  replay_value: ReplayValue | null;
  notes: string | null;
}

export interface Song {
  id: string;
  spotify_track_id: string | null;
  spotify_album_id: string | null;
  apple_track_id: string | null;
  apple_url: string | null;
  title: string;
  artist: string;
  album_title: string | null;
  cover_image_url: string | null;
  spotify_url: string | null;
  release_date: string | null;
  duration_ms: number | null;
  created_by: string | null;
  created_at: string;
}

export interface SongRating {
  id: string;
  song_id: string;
  user_id: string;
  rating: number;
  replay_value: ReplayValue | null;
  notes: string | null;
  updated_at: string;
}

export interface SongWithMyRating extends Song {
  my_rating: SongRating;
}

export interface ExtensionAccessToken {
  id: string;
  user_id: string;
  label: string;
  created_at: string;
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

export interface Friendship {
  id: string;
  user_id: string;
  friend_id: string;
  status: FriendStatus;
  created_at: string;
}

export interface Comment {
  id: string;
  target_type: CommentTarget;
  target_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

export type FollowSource = "spotify" | "apple" | "spotify_kept";

export interface FollowedArtist {
  id: string;
  user_id: string;
  spotify_artist_id: string | null;
  apple_artist_id: string | null;
  /** spotify = not yet reviewed for Apple Music; spotify_kept = user chose to keep Spotify. */
  source: FollowSource;
  name: string;
  created_at: string;
}

export interface ArtistRelease {
  id: string;
  spotify_artist_id: string | null;
  apple_artist_id: string | null;
  artist_name: string;
  spotify_album_id: string | null;
  apple_collection_id: string | null;
  title: string;
  album_type: string | null;
  release_date: string | null;
  cover_url: string | null;
  first_seen_at: string;
}

export interface Listen {
  id: string;
  user_id: string;
  album_id: string;
  listened_on: string;
  relisten: boolean;
  note: string | null;
  /** Your album score when the listen was logged. */
  score: number | null;
  created_at: string;
}

export interface AlbumList {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  ranked: boolean;
  created_at: string;
  updated_at: string;
}

export interface AlbumListItem {
  id: string;
  list_id: string;
  album_id: string;
  position: number;
  note: string | null;
  created_at: string;
}

// ---- Composite / view types used by the UI ----

export interface AlbumWithMyRating extends Album {
  my_overall: number | null;
  track_count: number;
}

export interface CommentWithAuthor extends Comment {
  author: Pick<Profile, "id" | "display_name" | "avatar_url">;
}
