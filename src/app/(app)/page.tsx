import Link from "next/link";
import type { ReactNode } from "react";
import { ActivityRows } from "@/components/ActivityFeed";
import { Avatar } from "@/components/Avatar";
import {
  ContinueRatingHero,
  type ContinueAlbum,
} from "@/components/ContinueRatingHero";
import {
  DashboardRecentRatings,
  type DashboardRecentItem,
} from "@/components/DashboardRecentRatings";
import { NowPlayingRows } from "@/components/NowPlaying";
import { MonthlyFavoritesCard } from "@/components/MonthlyFavoritesCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { IconChart, IconChevronRight, IconQueue } from "@/components/icons";
import { getFriendActivity } from "@/lib/activity";
import {
  formatMonthLabel,
  getFriendsMonthlyFavorites,
  getMonthlyFavorites,
  monthKey,
  monthParam,
} from "@/lib/monthlyFavorites";
import { resumeIndex } from "@/lib/scoreDraft";
import { getFriendsListening } from "@/lib/now-playing-data";
import { getMySongRatings } from "@/lib/songRatings";
import { createClient } from "@/lib/supabase/server";
import type { Album } from "@/lib/types";

type DashboardTrack = { id: string; name: string; track_order: number };
type RatingWithAlbum = {
  overall_rating: number | null;
  updated_at: string;
  album: (Album & { tracks: DashboardTrack[] }) | null;
};
type TrackRatingWithAlbum = {
  track_id: string;
  track: { album_id: string } | null;
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const userId = user!.id;
  const currentMonth = monthKey();

  const [
    mineResult,
    trackRatingsResult,
    friendshipsResult,
    mySongs,
    myPicks,
  ] = await Promise.all([
    supabase
      .from("ratings")
      .select("overall_rating, updated_at, album:albums(*, tracks(id, name, track_order))")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(20),
    supabase
      .from("track_ratings")
      .select("track_id, track:tracks!inner(album_id)")
      .eq("user_id", userId),
    supabase
      .from("friendships")
      .select("user_id, friend_id")
      .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
      .eq("status", "accepted"),
    getMySongRatings(supabase, userId, 4),
    getMonthlyFavorites(supabase, userId, currentMonth),
  ]);

  const myAlbums = ((mineResult.data ?? []) as unknown as RatingWithAlbum[]).filter(
    (rating): rating is RatingWithAlbum & { album: Album & { tracks: DashboardTrack[] } } =>
      rating.album !== null,
  );
  const ratedTrackIdsByAlbum = new Map<string, Set<string>>();
  for (const rating of (trackRatingsResult.data ?? []) as unknown as TrackRatingWithAlbum[]) {
    if (!rating.track) continue;
    const ids = ratedTrackIdsByAlbum.get(rating.track.album_id) ?? new Set<string>();
    ids.add(rating.track_id);
    ratedTrackIdsByAlbum.set(rating.track.album_id, ids);
  }

  const inProgress = myAlbums.find((rating) => {
    const total = rating.album.tracks.length;
    const rated = ratedTrackIdsByAlbum.get(rating.album.id)?.size ?? 0;
    return total > 0 && rated < total;
  });
  const continueItem: ContinueAlbum | null = inProgress
    ? buildContinueItem(inProgress, ratedTrackIdsByAlbum)
    : null;

  const recentItems: DashboardRecentItem[] = [
    // Opening an album can save it with nothing scored yet; that isn’t rated.
    ...myAlbums.filter((rating) => ratedTrackIdsByAlbum.has(rating.album.id)).map((rating) => ({
      id: rating.album.id,
      kind: "Album" as const,
      href: `/album/${rating.album.id}`,
      title: rating.album.title,
      artist: rating.album.artist,
      coverUrl: rating.album.cover_image_url,
      score: rating.overall_rating == null ? null : Number(rating.overall_rating),
      progress: progress(rating.album, ratedTrackIdsByAlbum),
      updatedAt: rating.updated_at,
    })),
    ...mySongs.map((song) => ({
      id: song.id,
      kind: "Song" as const,
      href: "/songs",
      title: song.title,
      artist: song.artist,
      coverUrl: song.cover_image_url,
      score: Number(song.my_rating.rating),
      progress: null,
      updatedAt: song.my_rating.updated_at,
    })),
  ]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 8);

  const friendIds = (friendshipsResult.data ?? []).map((friendship) =>
    friendship.user_id === userId ? friendship.friend_id : friendship.user_id,
  ) as string[];
  const [activity, friendsPicks, listening] = await Promise.all([
    getFriendActivity(supabase, userId, friendIds),
    getFriendsMonthlyFavorites(supabase, friendIds, currentMonth),
    friendIds.length > 0 ? getFriendsListening(supabase, userId) : [],
  ]);

  const month = formatMonthLabel(currentMonth).split(" ")[0];

  // Computers get two columns: your albums on the left, friends and links on the right.
  // The order here is the order on a phone, and for the keyboard.
  return (
    <div className="space-y-3.5 lg:space-y-5">
      <PageHeader title="Home" />

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-8">
        <ContinueRatingHero item={continueItem} />

        <section aria-labelledby="recently-rated" className="min-w-0 space-y-2.5">
          <Heading id="recently-rated" title="Recently Rated" href="/albums" link="See All" />
          {recentItems.length > 0 ? (
            <DashboardRecentRatings items={recentItems} />
          ) : (
            <div className="card text-sm text-muted">
              Nothing rated yet. <Link href="/album/new" className="text-accent-ink hover:underline">Add your first album</Link>
            </div>
          )}
        </section>

        <div className="min-w-0 space-y-7 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <section aria-labelledby="friends-now" className="min-w-0 space-y-2.5">
            <Heading id="friends-now" title="Friends" href="/activity?view=friends" link="See All" />
            <ul className="list-group [--row-inset:4.5rem]">
              <NowPlayingRows initial={listening} />
              <ActivityRows items={activity} limit={listening.length > 1 ? 3 : 4} />
            </ul>
          </section>

          <section aria-labelledby="for-you" className="min-w-0 space-y-2.5">
            <Heading id="for-you" title="For You" />
            <ul className="list-group [--row-inset:3.25rem]">
              <ForYou href="/recap" icon={<IconChart />} title={`${month} Recap`} text="Your month so far" />
              <ForYou href="/queue" icon={<IconQueue />} title="Next Listens" text="Saved albums and what you’re playing" />
            </ul>
          </section>
        </div>

        <section aria-labelledby="month-favourites" className="min-w-0 space-y-2.5" data-tour="monthly-favourites">
          <Heading id="month-favourites" title={`${month} Favourites`} href="/favourites" link={myPicks.length > 0 ? "Edit" : "Add Songs"} />
          <div className="card overflow-hidden">
            {myPicks.length > 0 ? (
              <MonthlyFavoritesCard picks={myPicks} />
            ) : (
              <p className="text-sm text-muted">Pick the songs you keep returning to this month.</p>
            )}
          </div>
          {friendsPicks.length > 0 ? (
            <div role="group" aria-label={`Friends’ ${month} favourites`} className="flex flex-wrap gap-2 pt-1">
              {friendsPicks.map((friend) => (
                <Link key={friend.userId} href={`/friends/${friend.userId}/favourites/${monthParam(currentMonth)}`} className="btn btn-outline max-w-full pl-2">
                  <Avatar url={friend.avatar} name={friend.name} size={26} />
                  <span className="min-w-0 truncate">{friend.name ?? "A friend"}</span>
                  <span className="font-normal text-muted">{friend.picks.length} {friend.picks.length === 1 ? "pick" : "picks"}</span>
                </Link>
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function Heading({ id, title, href, link }: { id: string; title: string; href?: string; link?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1">
      <h2 id={id} className="section-title min-w-0">{title}</h2>
      {href ? <Link href={href} aria-label={`${link}: ${title}`} className="see-all">{link}</Link> : null}
    </div>
  );
}

function ForYou({ href, icon, title, text }: { href: string; icon: ReactNode; title: string; text: string }) {
  return (
    <li>
      <Link href={href} className="list-row">
        <span className="shrink-0 text-accent-ink">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold lg:text-sm">{title}</span>
          <span className="block text-sm text-muted lg:text-xs">{text}</span>
        </span>
        <IconChevronRight size={17} className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}

/** "5 of 12" for an album that still has tracks to score. */
function progress(album: { id: string; tracks: DashboardTrack[] }, ratedTrackIdsByAlbum: Map<string, Set<string>>): string | null {
  const rated = ratedTrackIdsByAlbum.get(album.id)?.size ?? 0;
  return rated < album.tracks.length ? `${rated} of ${album.tracks.length}` : null;
}

function buildContinueItem(
  rating: RatingWithAlbum & { album: Album & { tracks: DashboardTrack[] } },
  ratedTrackIdsByAlbum: Map<string, Set<string>>,
): ContinueAlbum {
  const ratedIds = ratedTrackIdsByAlbum.get(rating.album.id) ?? new Set<string>();
  const tracks = rating.album.tracks.toSorted((a, b) => a.track_order - b.track_order);
  // The same rule as the album page’s own button.
  const next = tracks[resumeIndex(tracks.map((track) => (ratedIds.has(track.id) ? 1 : null)))] ?? null;

  return {
    album: rating.album,
    score: rating.overall_rating == null ? null : Number(rating.overall_rating),
    ratedTracks: ratedIds.size,
    totalTracks: tracks.length,
    nextTrack: next ? { id: next.id, name: next.name, order: next.track_order } : null,
  };
}
