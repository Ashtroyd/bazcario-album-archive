import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";

/** A row of `now_playing`, minus whose it is. */
export type NowPlayingRow = {
  spotify_track_id: string;
  spotify_album_id: string;
  track_name: string;
  artist_name: string;
  album_name: string;
  cover_url: string | null;
  playing_until: string;
};

/** What a friend is playing, or played last. */
export type FriendListening = {
  userId: string;
  name: string | null;
  avatarUrl: string | null;
  track: string;
  artist: string;
  album: string;
  coverUrl: string | null;
  playing: boolean;
  /** When it last played, for tracks that have finished. */
  at: string;
  /** The archive's album page, when the album has been added. */
  albumId: string | null;
  spotifyUrl: string;
};

const SPOTIFY_ID = /^[A-Za-z0-9]{22}$/;
/** Between songs the extension waits a few seconds; don't blink to "played" meanwhile. */
const GRACE_MS = 60_000;
/** Longest one report counts for (long mixes report again when they run out). */
const MAX_REMAINING_MS = 3 * 60 * 60 * 1000;
/** Older than this and it's no longer "recently". */
export const RECENT_MS = 24 * 60 * 60 * 1000;

const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 300) : "");

/** Spotify's desktop app names covers `spotify:image:<hash>`; browsers need the web address. */
export function spotifyCoverUrl(value: unknown): string | null {
  const hash = typeof value === "string" ? value.match(/^spotify:image:([a-f0-9]{40})$/)?.[1] : undefined;
  const url = normalizeTrustedCoverUrl(hash ? `https://i.scdn.co/image/${hash}` : value);
  return url && url.length <= 500 ? url : null;
}

/** The extension's report as a row to save, or null when it isn't a valid one. */
export function parseNowPlaying(value: unknown, now: number): NowPlayingRow | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const { spotifyTrackId, spotifyAlbumId } = input;
  const trackName = text(input.trackName);
  const remaining = Number(input.remainingMs);
  if (typeof spotifyTrackId !== "string" || !SPOTIFY_ID.test(spotifyTrackId)) return null;
  if (typeof spotifyAlbumId !== "string" || !SPOTIFY_ID.test(spotifyAlbumId)) return null;
  if (!trackName || !Number.isFinite(remaining) || remaining < 0) return null;
  return {
    spotify_track_id: spotifyTrackId,
    spotify_album_id: spotifyAlbumId,
    track_name: trackName,
    artist_name: text(input.artistName),
    album_name: text(input.albumName),
    cover_url: spotifyCoverUrl(input.imageUrl),
    playing_until: new Date(now + Math.min(remaining, MAX_REMAINING_MS) + GRACE_MS).toISOString(),
  };
}

/** Playing now first, then the most recent; nothing older than a day. */
export function buildListening(
  rows: (NowPlayingRow & { user_id: string })[],
  people: Map<string, { name: string | null; avatar: string | null; hidden: boolean }>,
  albumIds: Map<string, string>,
  now: number,
): FriendListening[] {
  return rows
    .map((row) => ({ row, until: new Date(row.playing_until).getTime(), person: people.get(row.user_id) }))
    .filter(({ until, person }) => person && !person.hidden && until > now - RECENT_MS)
    .sort((a, b) => Number(b.until > now) - Number(a.until > now) || b.until - a.until)
    .map(({ row, until, person }) => ({
      userId: row.user_id,
      name: person!.name,
      avatarUrl: person!.avatar,
      track: row.track_name,
      artist: row.artist_name,
      album: row.album_name,
      coverUrl: row.cover_url,
      playing: until > now,
      at: row.playing_until,
      albumId: albumIds.get(row.spotify_album_id) ?? null,
      spotifyUrl: `https://open.spotify.com/track/${row.spotify_track_id}`,
    }));
}
