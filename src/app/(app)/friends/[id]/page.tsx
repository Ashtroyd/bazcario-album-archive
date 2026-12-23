import type { Metadata } from "next";
import { getProfileName, titled } from "@/lib/page-metadata";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { AlbumScore, albumScore } from "@/components/AlbumScore";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { IconChevronRight } from "@/components/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { MonthlyFavoritesCard } from "@/components/MonthlyFavoritesCard";
import { NowPlayingCard } from "@/components/NowPlaying";
import { getFriendsListening } from "@/lib/now-playing-data";
import { albumAgreement, computeTasteMatch, matchWords, suggestFromFriend } from "@/lib/tasteMatch";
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

  const name = profile.display_name ?? "Friend";
  const summary = [
    agreement.closest ? { label: "Agree Most", ...agreement.closest } : null,
    agreement.furthest ? { label: "Split Most", ...agreement.furthest } : null,
  ].filter((row) => row != null);

  return (
    <div className="space-y-8">
      <div>
        <PageHeader back={{ href: "/friends", label: "Friends" }} />
        <div className="-mt-9 flex flex-col items-center px-12 text-center">
          <Avatar url={profile.avatar_url} name={profile.display_name} size={96} />
          <h1 className="mt-3 max-w-full page-title wrap-anywhere">{name}</h1>
          <p className="text-sm text-muted">
            {rated.length} {rated.length === 1 ? "album" : "albums"}{avg != null ? `, ${albumScore(avg)} on average` : ""}
          </p>
        </div>
      </div>

      {listening || (areFriends && (taste.matchPct != null || sharedAlbums.length > 0)) ? (
        <div className="mx-auto max-w-2xl space-y-4">
          {listening ? <NowPlayingCard item={listening} showFriend={false} /> : null}
          {areFriends && (taste.matchPct != null || sharedAlbums.length > 0) ? (
            <section aria-label="Taste match" className="list-group">
              <div className="flex items-center gap-4 px-4 py-4">
                {taste.matchPct != null ? <p className="text-5xl leading-none font-bold tracking-[-0.03em] text-ink tabular-nums">{taste.matchPct}%</p> : null}
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{matchWords(taste.matchPct) ?? "Taste Match"}</p>
                  <p className="text-sm text-muted">
                    {sharedAlbums.length} shared {sharedAlbums.length === 1 ? "album" : "albums"}
                    {taste.matchPct != null ? `, ${taste.sharedTracks} ${taste.sharedTracks === 1 ? "track" : "tracks"}` : ""}
                  </p>
                </div>
              </div>
              {summary.map((row) => (
                <Link key={row.label} href={`/album/${row.albumId}/compare/${id}`} className="list-row">
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted">{row.label}</span>
                    <span className="block truncate album-name">{row.title}</span>
                  </span>
                  <span className="shrink-0 text-sm text-muted tabular-nums">You <b className="font-semibold text-ink">{albumScore(row.mine)}</b>, them <b className="font-semibold text-ink">{albumScore(row.theirs)}</b></span>
                  <IconChevronRight size={16} className="shrink-0 text-muted" />
                </Link>
              ))}
            </section>
          ) : null}
        </div>
      ) : null}

      {suggestions.length > 0 && (
        <section>
          <h2 className="section-title">You’d Probably Like</h2>
          <p className="mt-0.5 mb-3 text-sm text-muted">Their highest scores that you haven’t rated yet.</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
            {suggestions.map((s) => <li key={s.albumId} className="min-w-0"><FriendAlbum album={s.album} score={s.score} /></li>)}
          </ul>
        </section>
      )}

      {areFriends && monthlyPicks.length > 0 && (
        <section>
          <h2 className="mb-3 section-title">{formatMonthLabel(currentMonth)} Favourites</h2>
          <div className="card"><MonthlyFavoritesCard picks={monthlyPicks} /></div>
        </section>
      )}

      {areFriends && pastMonths.length > 0 && (
        <section>
          <h2 className="mb-3 section-title">Past Favourites</h2>
          <ul className="list-group">
            {pastMonths.map((m) => (
              <li key={m}>
                <Link href={`/friends/${id}/favourites/${monthParam(m)}`} className="list-row justify-between">
                  {formatMonthLabel(m)}
                  <IconChevronRight size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!areFriends ? (
        <p className="card text-center text-sm text-muted">You’re not friends yet, so their ratings are private.</p>
      ) : rated.length === 0 ? (
        <p className="card text-center text-sm text-muted">No ratings yet.</p>
      ) : (
        <section>
          <h2 className="mb-3 section-title">All Albums</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 lg:grid-cols-5">
            {rated.map((r) => (
              <li key={r.album!.id} className="min-w-0">
                <FriendAlbum album={r.album!} score={r.overall_rating} />
                <Link href={`/album/${r.album!.id}/compare/${id}`} aria-label={`Compare ${r.album!.title}`} className="inline-flex min-h-11 items-center text-sm text-accent-ink hover:underline dense:min-h-8 dense:text-xs">
                  Compare
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A cover with their score, laid out as in the library. */
function FriendAlbum({ album, score }: { album: Album; score: number | null }) {
  return (
    <Link href={`/album/${album.id}`} className="group block">
      <CoverImage sizes={COVER_SIZES.tile} url={album.cover_image_url} alt="" className="aspect-square w-full" />
      <div className="mt-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate album-name text-sm group-hover:underline" title={album.title}>{album.title}</h3>
          <p className="truncate text-xs text-muted">{album.artist}</p>
        </div>
        <AlbumScore score={score} className="text-base leading-5" />
      </div>
    </Link>
  );
}
