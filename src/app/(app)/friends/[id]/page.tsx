import type { Metadata } from "next";
import { getProfileName, titled } from "@/lib/page-metadata";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { AlbumCard } from "@/components/AlbumCard";
import { MonthlyFavoritesCard } from "@/components/MonthlyFavoritesCard";
import { NowPlayingCard } from "@/components/NowPlaying";
import { getFriendsListening } from "@/lib/now-playing-data";
import { cn, formatScore } from "@/lib/utils";
import { albumAgreement, computeTasteMatch, matchColor, matchWords, suggestFromFriend } from "@/lib/tasteMatch";
import {
  formatMonthLabel,
  getMonthlyFavorites,
  listMonthsWithPicks,
  monthKey,
  monthParam,
} from "@/lib/monthlyFavorites";
import type { Album, Profile } from "@/lib/types";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return titled((await getProfileName(id)) ?? "Friend");
}

export default async function FriendProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.id === id) redirect("/profile");

  const { data: profileData } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!profileData) notFound();
  const profile = profileData as Profile;

  const { data: friendship } = await supabase
    .from("friendships")
    .select("status")
    .or(
      `and(user_id.eq.${user!.id},friend_id.eq.${id}),and(user_id.eq.${id},friend_id.eq.${user!.id})`,
    )
    .maybeSingle();
  const areFriends = friendship?.status === "accepted";

  const { data: ratingsData } = await supabase
    .from("ratings")
    .select("overall_rating, album:albums(*)")
    .eq("user_id", id)
    .order("overall_rating", { ascending: false, nullsFirst: false });

  const ratings = (ratingsData ?? []) as unknown as {
    overall_rating: number | null;
    album: Album | null;
  }[];
  const rated = ratings.filter((r) => r.album);
  const scored = rated
    .map((r) => r.overall_rating)
    .filter((n): n is number => n != null)
    .map(Number);
  const avg = scored.length
    ? scored.reduce((a, b) => a + b, 0) / scored.length
    : null;

  // Taste-match + shared-album stats.
  const { data: myRatingsData } = await supabase
    .from("ratings")
    .select("album_id, overall_rating")
    .eq("user_id", user!.id);
  const myOverall = new Map<string, number>();
  for (const r of myRatingsData ?? [])
    if (r.overall_rating != null)
      myOverall.set(r.album_id, Number(r.overall_rating));

  const myRatedIds = new Set((myRatingsData ?? []).map((r) => r.album_id as string));
  const sharedAlbums = rated.filter((r) => myOverall.has(r.album!.id));
  const agreement = albumAgreement(
    sharedAlbums
      .filter((r) => r.overall_rating != null)
      .map((r) => ({
        albumId: r.album!.id,
        title: r.album!.title,
        mine: myOverall.get(r.album!.id)!,
        theirs: Number(r.overall_rating),
      })),
  );
  const suggestions = areFriends
    ? suggestFromFriend(
        rated
          .filter((r) => r.overall_rating != null)
          .map((r) => ({ albumId: r.album!.id, title: r.album!.title, score: Number(r.overall_rating), album: r.album! })),
        myRatedIds,
      )
    : [];

  let taste: { matchPct: number | null; sharedTracks: number } = {
    matchPct: null,
    sharedTracks: 0,
  };
  if (areFriends) {
    const [{ data: myTR }, { data: theirTR }] = await Promise.all([
      supabase
        .from("track_ratings")
        .select("track_id, rating")
        .eq("user_id", user!.id),
      supabase.from("track_ratings").select("track_id, rating").eq("user_id", id),
    ]);
    const myMap = new Map<string, number>(
      (myTR ?? []).map((r) => [r.track_id as string, Number(r.rating)]),
    );
    const theirMap = new Map<string, number>(
      (theirTR ?? []).map((r) => [r.track_id as string, Number(r.rating)]),
    );
    taste = computeTasteMatch(myMap, theirMap);
  }

  const currentMonth = monthKey();
  const [monthlyPicks, favouriteMonths, [listening]] = areFriends
    ? await Promise.all([
        getMonthlyFavorites(supabase, id, currentMonth),
        listMonthsWithPicks(supabase, id),
        getFriendsListening(supabase, user!.id, id),
      ])
    : [[], [], []];
  const pastMonths = favouriteMonths.filter((m) => m !== currentMonth);

  return (
    <div className="space-y-6">
      <Link href="/friends" className="text-sm text-muted hover:underline">
        ← Friends
      </Link>

      <div className="flex items-center gap-4">
        <Avatar url={profile.avatar_url} name={profile.display_name} size={64} />
        <div>
          <h1 data-long className="page-title">
            {profile.display_name ?? "Friend"}
          </h1>
          <p className="text-sm text-muted">
            {rated.length} album{rated.length === 1 ? "" : "s"} · avg{" "}
            {formatScore(avg)}
          </p>
        </div>
      </div>

      {listening && (
        <div className="max-w-md">
          <NowPlayingCard item={listening} showFriend={false} />
        </div>
      )}

      {areFriends && (taste.matchPct != null || sharedAlbums.length > 0) && (
        <div className="card flex flex-col gap-x-8 gap-y-3 sm:flex-row sm:items-center">
          {taste.matchPct != null && (
            <div>
              <div
                className={cn("font-serif text-5xl leading-none font-extrabold tracking-[-0.03em] tabular-nums", matchColor(taste.matchPct))}
              >
                {taste.matchPct}%
              </div>
              <div className="mt-1 text-[13px] text-muted">
                Taste match · {taste.sharedTracks} shared track
                {taste.sharedTracks === 1 ? "" : "s"}
              </div>
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1 text-sm text-muted">
            {matchWords(taste.matchPct) ? (
              <div className="font-medium text-ink">{matchWords(taste.matchPct)}</div>
            ) : null}
            <div>
              {sharedAlbums.length} shared album
              {sharedAlbums.length === 1 ? "" : "s"}
            </div>
            {agreement.closest ? (
              <div>
                Agree most on{" "}
                <Link href={`/album/${agreement.closest.albumId}/compare/${id}`} className="text-body hover:underline">
                  {agreement.closest.title}
                </Link>{" "}
                ({formatScore(agreement.closest.mine)} vs {formatScore(agreement.closest.theirs)})
              </div>
            ) : null}
            {agreement.furthest ? (
              <div>
                Split most on{" "}
                <Link href={`/album/${agreement.furthest.albumId}/compare/${id}`} className="text-body hover:underline">
                  {agreement.furthest.title}
                </Link>{" "}
                ({formatScore(agreement.furthest.mine)} vs {formatScore(agreement.furthest.theirs)})
              </div>
            ) : null}
          </div>
        </div>
      )}

      {suggestions.length > 0 && (
        <section className="space-y-2">
          <div>
            <h2 className="card-title">You&apos;d probably like</h2>
            <p className="text-sm text-muted">
              {profile.display_name ?? "Their"}
              {profile.display_name ? "’s" : ""} highest scores that you haven&apos;t rated yet.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {suggestions.map((s) => (
              <AlbumCard
                key={s.albumId}
                album={s.album}
                rating={{ kind: "friend", score: s.score, name: profile.display_name, avatarUrl: profile.avatar_url }}
              />
            ))}
          </div>
        </section>
      )}

      {areFriends && monthlyPicks.length > 0 && (
        <section className="space-y-2">
          <h2 className="card-title">
            {formatMonthLabel(currentMonth)} favourites
          </h2>
          <div className="card">
            <MonthlyFavoritesCard picks={monthlyPicks} />
          </div>
        </section>
      )}

      {areFriends && pastMonths.length > 0 && (
        <section className="space-y-2">
          <h2 className="card-title">
            Past favourites
          </h2>
          <ul className="space-y-1.5">
            {pastMonths.map((m) => (
              <li key={m}>
                <Link
                  href={`/friends/${id}/favourites/${monthParam(m)}`}
                  className="block border border-line bg-surface px-3 py-2 text-sm text-body transition hover:border-line-strong"
                >
                  {formatMonthLabel(m)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!areFriends ? (
        <div className="card text-sm text-muted">
          You&apos;re not friends yet — their ratings are private.
        </div>
      ) : rated.length === 0 ? (
        <div className="card text-sm text-muted">No ratings yet.</div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {rated.map((r) => (
            <div key={r.album!.id} className="space-y-1">
              <AlbumCard
                album={r.album!}
                rating={{
                  kind: "friend",
                  score:
                    r.overall_rating != null ? Number(r.overall_rating) : null,
                  name: profile.display_name,
                  avatarUrl: profile.avatar_url,
                }}
              />
              <Link
                href={`/album/${r.album!.id}/compare/${id}`}
                className="block text-center text-xs text-accent hover:underline"
              >
                compare →
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
