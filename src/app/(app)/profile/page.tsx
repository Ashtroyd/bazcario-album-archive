import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/auth";
import { FavoriteTrackPicker } from "@/components/FavoriteTrackPicker";
import { ProfileSettingsCard } from "@/components/ProfileSettingsCard";
import { PasswordSettingsCard } from "@/components/PasswordSettingsCard";
import { SpotifyExtensionCard } from "@/components/SpotifyExtensionCard";
import { MonthlyFavoritesMonthSection } from "@/components/MonthlyFavoritesMonthSection";
import { StatBars } from "@/components/StatBars";
import { loadTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "@/lib/finished";
import { formatScore } from "@/lib/utils";
import type { ExtensionAccessToken } from "@/lib/types";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const supabase = await createClient();
  const profile = await getMyProfile();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: ratingsData }, trackScoreRows] = await Promise.all([
    supabase
      .from("ratings")
      .select("overall_rating, album:albums(id, title, genre, tracks(count))")
      .eq("user_id", user!.id),
    loadTrackScores(supabase, user!.id),
  ]);
  const rated = (ratingsData ?? []) as unknown as {
    overall_rating: number | null;
    album: ({ id: string; title: string; genre: string | null } & TrackTotal) | null;
  }[];
  const ratedAlbums = rated.filter((r) => r.album);
  // The average and top album only use albums with every track scored.
  const { finished } = splitFinished(rated, scoredPerAlbum(trackScoreRows));

  const { data: trData } = await supabase
    .from("track_ratings")
    .select("rating, tracks(id, name, albums(title))")
    .eq("user_id", user!.id);
  const trackRatings = (trData ?? []) as unknown as {
    rating: number | string;
    tracks: {
      id: string;
      name: string;
      albums: { title: string } | null;
    } | null;
  }[];

  const { data: extensionTokenData } = await supabase
    .from("extension_access_tokens")
    .select("id, user_id, label, created_at, expires_at, last_used_at, revoked_at")
    .eq("user_id", user!.id)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  const extensionTokens = (extensionTokenData ?? []) as ExtensionAccessToken[];

  // ---- Aggregate stats ----
  const overalls = finished
    .map((r) => r.overall_rating)
    .filter((n): n is number => n != null)
    .map(Number);
  const avgOverall = overalls.length
    ? overalls.reduce((a, b) => a + b, 0) / overalls.length
    : null;

  let topAlbum: { title: string; score: number } | null = null;
  for (const r of finished) {
    const s = r.overall_rating != null ? Number(r.overall_rating) : null;
    if (s != null && (!topAlbum || s > topAlbum.score))
      topAlbum = { title: r.album!.title, score: s };
  }

  const genreCount: Record<string, number> = {};
  for (const r of ratedAlbums) {
    const g = r.album!.genre;
    if (g) genreCount[g] = (genreCount[g] || 0) + 1;
  }
  const topGenres = Object.entries(genreCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, value]) => ({ label, value }));

  const trackScores = trackRatings
    .map((t) => Number(t.rating))
    .filter((n) => Number.isFinite(n));
  const avgTrack = trackScores.length
    ? trackScores.reduce((a, b) => a + b, 0) / trackScores.length
    : null;

  const ranges = [
    { label: "9–10", min: 9, max: 10.001 },
    { label: "8–9", min: 8, max: 9 },
    { label: "7–8", min: 7, max: 8 },
    { label: "6–7", min: 6, max: 7 },
    { label: "< 6", min: -1, max: 6 },
  ];
  const distribution = ranges.map((b) => ({
    label: b.label,
    value: trackScores.filter((s) => s >= b.min && s < b.max).length,
  }));

  const personality =
    avgTrack == null
      ? null
      : avgTrack >= 8.5
        ? "Generous"
        : avgTrack >= 7
          ? "Balanced"
          : "Critical";

  const { count: friendCount } = await supabase
    .from("friendships")
    .select("*", { count: "exact", head: true })
    .or(`user_id.eq.${user!.id},friend_id.eq.${user!.id}`)
    .eq("status", "accepted");

  const stats = [
    { label: "Albums rated", value: String(ratedAlbums.length) },
    { label: "Tracks rated", value: String(trackScores.length) },
    { label: "Avg rating", value: formatScore(avgOverall) },
    { label: "Friends", value: String(friendCount ?? 0) },
  ];

  // Manual favourite-track pick.
  const { data: favRow } = await supabase
    .from("profiles")
    .select("favorite_track_id")
    .eq("id", user!.id)
    .maybeSingle();
  const favTrackId =
    (favRow?.favorite_track_id as string | null | undefined) ?? null;
  const trackList = Array.from(
    new Map(
      trackRatings
        .filter((t) => t.tracks?.id)
        .map((t) => [
          t.tracks!.id,
          {
            id: t.tracks!.id,
            name: t.tracks!.name,
            album: t.tracks!.albums?.title ?? null,
          },
        ]),
    ).values(),
  );
  const favTrack = trackList.find((t) => t.id === favTrackId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl font-bold text-ink">Profile</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/stats" className="btn btn-outline text-sm">Stats</Link>
          <Link href="/diary" className="btn btn-outline text-sm">Diary</Link>
          <Link href="/lists" className="btn btn-outline text-sm">Lists</Link>
          <Link href="/charts" className="btn btn-outline text-sm">Charts</Link>
          <Link href="/recap" className="btn btn-outline text-sm">Monthly recap</Link>
          <Link href="/recap/year" className="btn btn-outline text-sm">Year in music</Link>
          <Link href="/favourites" className="btn btn-outline text-sm">
            Favourite songs
          </Link>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <div className="space-y-6">
          <ProfileSettingsCard
            visibility={profile?.visibility ?? "friends"}
            hideActivity={profile?.hide_activity === true}
            avatarUrl={profile?.avatar_url ?? null}
            displayName={profile?.display_name ?? null}
            email={user?.email ?? null}
          />
          <PasswordSettingsCard />
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 gap-4 self-start">
          {stats.map((s) => (
            <div key={s.label} className="card">
              <div className="eyebrow">
                {s.label}
              </div>
              <div className="mt-1 text-2xl font-bold text-ink">{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      <SpotifyExtensionCard
        connections={extensionTokens}
        shareListening={profile?.share_listening === true}
        activityHidden={profile?.hide_activity === true}
      />

      <MonthlyFavoritesMonthSection userId={user!.id} />

      {ratedAlbums.length > 0 && (
        <>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="card">
              <h2 className="mb-3 text-sm font-semibold text-ink">
                Your rating distribution
              </h2>
              {trackScores.length > 0 ? (
                <StatBars data={distribution} colorClass="bg-accent" />
              ) : (
                <p className="text-sm text-muted">
                  Rate some tracks to see this.
                </p>
              )}
            </div>
            <div className="card">
              <h2 className="mb-3 text-sm font-semibold text-ink">Top genres</h2>
              {topGenres.length > 0 ? (
                <StatBars data={topGenres} colorClass="bg-sage" />
              ) : (
                <p className="text-sm text-muted">No genres yet.</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <Highlight
              label="Highest-rated album"
              value={topAlbum?.title ?? "—"}
              sub={topAlbum ? formatScore(topAlbum.score) : undefined}
            />
            <div className="card">
              <div className="eyebrow">
                Favourite track
              </div>
              <FavoriteTrackPicker tracks={trackList} current={favTrackId} />
              {favTrack?.album && (
                <div className="mt-1 truncate text-xs text-muted">
                  {favTrack.album}
                </div>
              )}
            </div>
            <Highlight
              label="Rating style"
              value={personality ?? "—"}
              sub={avgTrack != null ? `avg track ${formatScore(avgTrack)}` : undefined}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Highlight({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="card">
      <div className="eyebrow">
        {label}
      </div>
      <div className="mt-1 truncate font-semibold text-ink" title={value}>
        {value}
      </div>
      {sub && <div className="text-xs text-muted">{sub}</div>}
    </div>
  );
}
