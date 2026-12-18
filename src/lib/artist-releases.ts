import type { SupabaseClient } from "@supabase/supabase-js";
import { getArtistAlbums, SpotifyRateLimitError } from "@/lib/spotify";

/**
 * Spotify release dates can be year- or month-precision ("2024", "2024-05");
 * the release_date column needs a full date.
 */
export function normalizeReleaseDate(raw: string): string {
  if (/^\d{4}$/.test(raw)) return `${raw}-01-01`;
  if (/^\d{4}-\d{2}$/.test(raw)) return `${raw}-01`;
  return raw;
}

export type ReleaseCheckResult = {
  artists: number;
  added: number;
  failures: string[];
  /** Set when Spotify rate-limited us: no Spotify calls until this time. */
  pausedUntil?: string;
  /** True when the run was skipped because an earlier pause is still active. */
  skipped?: boolean;
};

const JOB_NAME = "check-artist-releases";
// Used when Spotify gives no Retry-After. Quota windows are long, so err on
// the side of waiting; the 30-minute schedule picks up again afterwards.
const DEFAULT_PAUSE_SECONDS = 2 * 60 * 60;
const MIN_PAUSE_SECONDS = 15 * 60;
const MAX_PAUSE_SECONDS = 24 * 60 * 60;

/** How long to stop calling Spotify after a rate-limit error. */
export function pauseSeconds(retryAfterSeconds: number | null): number {
  const wanted = retryAfterSeconds ?? DEFAULT_PAUSE_SECONDS;
  return Math.min(Math.max(wanted, MIN_PAUSE_SECONDS), MAX_PAUSE_SECONDS);
}

/**
 * For every followed artist, fetch their latest albums/singles from Spotify
 * and cache any not already in `artist_releases`. Needs a service-role client
 * (artist_releases has no insert policy for normal users).
 *
 * Used by the scheduled endpoint (/api/cron/check-releases) and by
 * `npm run check-artist-releases`.
 */
export async function checkArtistReleases(
  supabase: SupabaseClient,
): Promise<ReleaseCheckResult> {
  const { data: state } = await supabase
    .from("job_state")
    .select("paused_until")
    .eq("name", JOB_NAME)
    .maybeSingle();
  const pausedUntil = state?.paused_until as string | null | undefined;
  if (pausedUntil && new Date(pausedUntil).getTime() > Date.now()) {
    return { artists: 0, added: 0, failures: [], pausedUntil, skipped: true };
  }

  const { data: follows, error } = await supabase
    .from("followed_artists")
    .select("spotify_artist_id, name");
  if (error) throw error;

  const artists = new Map<string, string>();
  for (const f of follows ?? []) artists.set(f.spotify_artist_id, f.name);

  const result: ReleaseCheckResult = { artists: artists.size, added: 0, failures: [] };

  // One artist at a time: Spotify answers bursts of parallel requests with
  // 503s, and with a handful of artists this still finishes in seconds.
  for (const [artistId, name] of artists) {
    let albums;
    try {
      albums = await getArtistAlbums(artistId);
    } catch (err) {
      if (err instanceof SpotifyRateLimitError) {
        // Every further call would be refused too and only extends the quota
        // window, so stop the whole run and pause the job.
        const until = new Date(Date.now() + pauseSeconds(err.retryAfterSeconds) * 1000);
        result.pausedUntil = until.toISOString();
        result.failures.push(`${name}: ${err.message}`);
        const { error: pauseError } = await supabase
          .from("job_state")
          .upsert({ name: JOB_NAME, paused_until: result.pausedUntil, updated_at: new Date().toISOString() });
        if (pauseError) result.failures.push(`Could not save pause: ${pauseError.message}`);
        break;
      }
      result.failures.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }
    if (!albums.length) continue;

    // One lookup per artist instead of one per album.
    const { data: existing } = await supabase
      .from("artist_releases")
      .select("spotify_album_id")
      .in("spotify_album_id", albums.map((a) => a.id));
    const known = new Set((existing ?? []).map((r) => r.spotify_album_id as string));

    const fresh = albums
      .filter((album) => !known.has(album.id))
      .map((album) => ({
        spotify_artist_id: artistId,
        artist_name: name,
        spotify_album_id: album.id,
        title: album.name,
        album_type: album.album_type,
        release_date: normalizeReleaseDate(album.release_date),
        cover_url: album.images[0]?.url ?? null,
      }));
    if (!fresh.length) continue;

    const { error: insertError } = await supabase
      .from("artist_releases")
      .upsert(fresh, { onConflict: "spotify_album_id", ignoreDuplicates: true });
    if (insertError) result.failures.push(`${name}: ${insertError.message}`);
    else result.added += fresh.length;
  }

  return result;
}
