import type { Metadata } from "next";
import Link from "next/link";
import { signout } from "@/app/actions/auth";
import { createClient } from "@/lib/supabase/server";
import { getMyProfile } from "@/lib/auth";
import { FavoriteTrackPicker } from "@/components/FavoriteTrackPicker";
import { ProfileSettingsCard } from "@/components/ProfileSettingsCard";
import { PasswordSettingsCard } from "@/components/PasswordSettingsCard";
import { SpotifyExtensionCard } from "@/components/SpotifyExtensionCard";
import { MonthlyFavoritesMonthSection } from "@/components/MonthlyFavoritesMonthSection";
import { AlbumScore, albumScore } from "@/components/AlbumScore";
import { IconCalendar, IconChart, IconChevronRight, IconHeart, IconList, IconMusic, IconPie, IconStar } from "@/components/icons";
import { StatBars } from "@/components/StatBars";
import { PageHeader } from "@/components/ui/PageHeader";
import { loadTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "@/lib/finished";
import type { ExtensionAccessToken } from "@/lib/types";

import { ThemeChoice, TourButton } from "./ProfileControls";

export const metadata: Metadata = { title: "Profile" };

const LINKS = [
  { href: "/stats", label: "Stats", Icon: IconPie },
  { href: "/diary", label: "Diary", Icon: IconCalendar },
  { href: "/lists", label: "Lists", Icon: IconList },
  { href: "/charts", label: "Charts", Icon: IconChart },
  { href: "/recap", label: "Monthly Recap", Icon: IconMusic },
  { href: "/recap/year", label: "Year in Music", Icon: IconStar },
  { href: "/favourites", label: "Monthly Favourites", Icon: IconHeart },
];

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
    { label: "Average album", value: albumScore(avgOverall) },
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
      <PageHeader phoneBack="/" title="Profile" />

      {/* One column on phones; on wide screens the music sits to the right of the settings. */}
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-6">
          <ProfileSettingsCard
            visibility={profile?.visibility ?? "friends"}
            hideActivity={profile?.hide_activity === true}
            avatarUrl={profile?.avatar_url ?? null}
            displayName={profile?.display_name ?? null}
            email={user?.email ?? null}
          />
          <nav aria-label="Your music" className="list-group [--row-inset:3.25rem]">
            {LINKS.map(({ href, label, Icon }) => (
              <Link key={href} href={href} className="list-row">
                <Icon size={22} className="shrink-0 text-accent" />
                <span className="flex-1">{label}</span>
                <IconChevronRight size={16} className="shrink-0 text-muted" />
              </Link>
            ))}
          </nav>
        </div>

        <div className="min-w-0 space-y-8 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <section>
            <h2 className="mb-3 section-title">Your Numbers</h2>
            <div className="list-group">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5 p-4 sm:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.label}>
                    <dt className="text-xs text-muted">{s.label}</dt>
                    <dd className="mt-0.5 stat">{s.value}</dd>
                  </div>
                ))}
              </dl>
              {ratedAlbums.length > 0 && (
                <>
                  <div className="list-row justify-between">
                    <span className="min-w-0">
                      <span className="block text-xs text-muted">Highest-rated album</span>
                      <span className="block truncate album-name" title={topAlbum?.title}>{topAlbum?.title ?? "None finished yet"}</span>
                    </span>
                    {topAlbum ? <AlbumScore score={topAlbum.score} className="text-lg" /> : null}
                  </div>
                  <div className="list-row justify-between">
                    <span>
                      <span className="block text-xs text-muted">Rating style</span>
                      <span className="block album-name">{personality ?? "–"}</span>
                    </span>
                    {avgTrack != null ? <span className="text-sm text-muted">{albumScore(avgTrack)} per track</span> : null}
                  </div>
                  <div className="px-4 pt-2 pb-4">
                    <p className="text-xs text-muted">Favourite track{favTrack?.album ? `, from ${favTrack.album}` : ""}</p>
                    <FavoriteTrackPicker tracks={trackList} current={favTrackId} />
                  </div>
                </>
              )}
            </div>
          </section>

          <MonthlyFavoritesMonthSection userId={user!.id} />

          {ratedAlbums.length > 0 && (
            <section>
              <h2 className="mb-3 section-title">How You Rate</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="card">
                  <h3 className="mb-3 card-title">Track Scores</h3>
                  {trackScores.length > 0 ? <StatBars data={distribution} /> : <p className="text-sm text-muted">Rate some tracks to see this.</p>}
                </div>
                <div className="card">
                  <h3 className="mb-3 card-title">Top Genres</h3>
                  {topGenres.length > 0 ? <StatBars data={topGenres} labelWidth="w-24" /> : <p className="text-sm text-muted">No genres yet.</p>}
                </div>
              </div>
            </section>
          )}
        </div>

        <section className="min-w-0 space-y-4">
          <h2 className="section-title">Settings</h2>
          <ThemeChoice />
          <PasswordSettingsCard />
          <SpotifyExtensionCard
            connections={extensionTokens}
            shareListening={profile?.share_listening === true}
            activityHidden={profile?.hide_activity === true}
          />
          <div className="list-group">
            <a href="/api/export?format=csv" download className="list-row text-accent-ink">Export Ratings as CSV</a>
            <a href="/api/export?format=xlsx" download className="list-row text-accent-ink">Export Ratings as Excel</a>
            <TourButton />
          </div>
          <form action={signout} className="list-group">
            <button type="submit" className="list-row justify-center text-danger">Sign Out</button>
          </form>
        </section>
      </div>
    </div>
  );
}
