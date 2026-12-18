import type { SupabaseClient } from "@supabase/supabase-js";
import { getAppleArtistReleases, releaseKey } from "@/lib/appleMusic";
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
  /** Artists checked on Apple Music and on Spotify. */
  apple: number;
  spotify: number;
  added: number;
  failures: string[];
  /** Set when Spotify rate-limited us: no Spotify calls until this time. */
  pausedUntil?: string;
  /** True when the Spotify part was skipped because an earlier pause is still active. */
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

export type FollowRow = {
  spotify_artist_id: string | null;
  apple_artist_id: string | null;
  source: string | null;
  name: string;
};

export type SourcePlan = {
  /** Apple artist id → name and any Spotify ids the same artist was followed by. */
  apple: Map<string, { name: string; spotifyIds: string[] }>;
  spotify: Map<string, string>;
};

/**
 * Confirmed artists are checked on Apple Music; everyone else's follows stay
 * on Spotify until reviewed (or kept there on purpose).
 */
export function planSources(follows: FollowRow[]): SourcePlan {
  const plan: SourcePlan = { apple: new Map(), spotify: new Map() };
  for (const f of follows) {
    if (f.source === "apple" && f.apple_artist_id) {
      const entry = plan.apple.get(f.apple_artist_id) ?? { name: f.name, spotifyIds: [] };
      if (f.spotify_artist_id && !entry.spotifyIds.includes(f.spotify_artist_id))
        entry.spotifyIds.push(f.spotify_artist_id);
      plan.apple.set(f.apple_artist_id, entry);
    } else if (f.spotify_artist_id) {
      plan.spotify.set(f.spotify_artist_id, f.name);
    }
  }
  return plan;
}

export type ExistingRelease = {
  artist_name: string;
  title: string;
  spotify_album_id: string | null;
  apple_collection_id: string | null;
};

export type CandidateRelease = { id: string; artistName: string; title: string };

/**
 * Releases not cached yet: new by id, and not the same artist + title already
 * stored from the other source (or as another edition).
 */
export function freshReleases<T extends CandidateRelease>(
  candidates: T[],
  existing: ExistingRelease[],
  source: "apple" | "spotify",
): T[] {
  const ids = new Set(
    existing
      .map((r) => (source === "apple" ? r.apple_collection_id : r.spotify_album_id))
      .filter(Boolean),
  );
  const keys = new Set(existing.map((r) => releaseKey(r.artist_name, r.title)));
  const out: T[] = [];
  for (const c of candidates) {
    const key = releaseKey(c.artistName, c.title);
    if (ids.has(c.id) || keys.has(key)) continue;
    keys.add(key);
    out.push(c);
  }
  return out;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

async function existingFor(
  supabase: SupabaseClient,
  name: string,
  ids: { apple?: string; spotify?: string[] },
): Promise<ExistingRelease[]> {
  const cols = "artist_name, title, spotify_album_id, apple_collection_id";
  const queries = [supabase.from("artist_releases").select(cols).ilike("artist_name", escapeLike(name)).limit(500)];
  if (ids.apple) queries.push(supabase.from("artist_releases").select(cols).eq("apple_artist_id", ids.apple).limit(500));
  if (ids.spotify?.length)
    queries.push(supabase.from("artist_releases").select(cols).in("spotify_artist_id", ids.spotify).limit(500));
  const results = await Promise.all(queries);
  return results.flatMap((r) => (r.data ?? []) as ExistingRelease[]);
}

/**
 * For every followed artist, fetch their latest releases (Apple Music for
 * confirmed artists, Spotify for the rest) and cache any not already in
 * `artist_releases`. Needs a service-role client (artist_releases has no
 * insert policy for normal users).
 *
 * Used by the scheduled endpoint (/api/cron/check-releases) and by
 * `npm run check-artist-releases`.
 */
export async function checkArtistReleases(
  supabase: SupabaseClient,
): Promise<ReleaseCheckResult> {
  const { data: follows, error } = await supabase
    .from("followed_artists")
    .select("spotify_artist_id, apple_artist_id, source, name");
  if (error) throw error;
  const plan = planSources((follows ?? []) as FollowRow[]);

  const result: ReleaseCheckResult = {
    artists: plan.apple.size + plan.spotify.size,
    apple: plan.apple.size,
    spotify: plan.spotify.size,
    added: 0,
    failures: [],
  };

  // Apple Music has no shared quota to protect, so it runs even while
  // Spotify is paused. One artist at a time keeps well inside its rate limit.
  for (const [appleId, { name, spotifyIds }] of plan.apple) {
    try {
      const releases = await getAppleArtistReleases(appleId);
      if (!releases.length) continue;
      const existing = await existingFor(supabase, name, { apple: appleId, spotify: spotifyIds });
      const fresh = freshReleases(releases, existing, "apple").map((r) => ({
        apple_artist_id: appleId,
        spotify_artist_id: spotifyIds[0] ?? null,
        artist_name: name,
        apple_collection_id: r.id,
        title: r.title,
        album_type: r.type,
        release_date: r.releaseDate,
        cover_url: r.coverUrl,
      }));
      if (!fresh.length) continue;
      const { error: insertError } = await supabase
        .from("artist_releases")
        .upsert(fresh, { onConflict: "apple_collection_id", ignoreDuplicates: true });
      if (insertError) result.failures.push(`${name}: ${insertError.message}`);
      else result.added += fresh.length;
    } catch (err) {
      result.failures.push(`${name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (plan.spotify.size === 0) return result;

  const { data: state } = await supabase
    .from("job_state")
    .select("paused_until")
    .eq("name", JOB_NAME)
    .maybeSingle();
  const pausedUntil = state?.paused_until as string | null | undefined;
  if (pausedUntil && new Date(pausedUntil).getTime() > Date.now()) {
    return { ...result, pausedUntil, skipped: true };
  }

  // One artist at a time: Spotify answers bursts of parallel requests with
  // 503s, and with a handful of artists this still finishes in seconds.
  for (const [artistId, name] of plan.spotify) {
    let albums;
    try {
      albums = await getArtistAlbums(artistId);
    } catch (err) {
      if (err instanceof SpotifyRateLimitError) {
        // Every further call would be refused too and only extends the quota
        // window, so stop the Spotify part and pause it.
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

    const existing = await existingFor(supabase, name, { spotify: [artistId] });
    const fresh = freshReleases(
      albums.map((a) => ({ ...a, artistName: name, title: a.name })),
      existing,
      "spotify",
    ).map((album) => ({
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
