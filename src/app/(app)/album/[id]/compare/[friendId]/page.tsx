import type { Metadata } from "next";
import { getAlbumHeading, getProfileName, titled } from "@/lib/page-metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Sleeve } from "@/components/album/Sleeve";
import { Comments } from "@/components/Comments";
import { trackScore } from "@/lib/albumStory";
import { visibleFriend } from "@/lib/compareVisibility";
import { compareHidden } from "@/lib/rate-together-text";
import { loadPairings } from "@/lib/rate-together-data";
import {
  CompareHeading,
  DetailColumn,
  PersonHeader,
  TrackSide,
  type RatingRow,
  type Side,
} from "@/components/compare/CompareParts";
import type { Album, CoverColors, ReplayValue, Track } from "@/lib/types";

const NIL = "00000000-0000-0000-0000-000000000000";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; friendId: string }>;
}): Promise<Metadata> {
  const { id, friendId } = await params;
  const [album, friend] = await Promise.all([
    getAlbumHeading(id),
    getProfileName(friendId),
  ]);
  const base = album ? album.title : "Album";
  return titled(`${base} vs ${friend ?? "friend"}`);
}

export default async function ComparePage({
  params,
}: {
  params: Promise<{ id: string; friendId: string }>;
}) {
  const { id, friendId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: album } = await supabase
    .from("albums")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!album) notFound();
  const a = album as Album;

  const [{ data: friendProfile }, { data: myProfile }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, display_name, avatar_url")
      .eq("id", friendId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("display_name, avatar_url")
      .eq("id", user!.id)
      .maybeSingle(),
  ]);

  const { data: tracksData, error: tracksError } = await supabase
    .from("tracks")
    .select("*")
    .eq("album_id", id)
    .order("track_order");
  const tracks = (tracksData ?? []) as Track[];
  const trackIds = tracks.map((t) => t.id);
  const inIds = trackIds.length ? trackIds : [NIL];

  const [{ data: mineTR, error: mineError }, { data: theirsTR, error: theirsError }, { data: ratingRows }, pairings] =
    await Promise.all([
      supabase
        .from("track_ratings")
        .select("track_id, rating, replay_value, notes")
        .eq("user_id", user!.id)
        .in("track_id", inIds),
      supabase
        .from("track_ratings")
        .select("track_id, rating, replay_value, notes")
        .eq("user_id", friendId)
        .in("track_id", inIds),
      supabase
        .from("ratings")
        .select(
          "user_id, overall_rating, first_listen_date, favorite_track_id, least_favorite_track_id, notes",
        )
        .eq("album_id", id)
        .in("user_id", [user!.id, friendId]),
      loadPairings(supabase, id),
    ]);
  // Without these there is no telling what to hide, so show the error page instead.
  if (tracksError || mineError || theirsError) throw tracksError ?? mineError ?? theirsError;

  const toSide = (r: {
    rating: number | string | null;
    replay_value: string | null;
    notes: string | null;
  }): Side => ({
    rating: r.rating != null ? Number(r.rating) : null,
    replay: (r.replay_value ?? null) as ReplayValue | null,
    notes: r.notes ?? null,
  });
  const myTR = new Map<string, Side>(
    (mineTR ?? []).map((r) => [r.track_id as string, toSide(r)]),
  );

  const rows = (ratingRows ?? []) as RatingRow[];
  const myRating = rows.find((r) => r.user_id === user!.id) ?? null;
  // Render the friend's side only from this: the raw rows still hold the hidden scores.
  const friend = visibleFriend(
    myTR,
    new Map((theirsTR ?? []).map((r) => [r.track_id as string, toSide(r)])),
    rows.find((r) => r.user_id === friendId) ?? null,
  );
  const trackName = (tid: string | null) =>
    tracks.find((t) => t.id === tid)?.name ?? null;

  const trackRows = tracks.map((t) => {
    const mine = myTR.get(t.id) ?? null;
    const theirs = friend.sides.get(t.id) ?? null;
    const gap =
      mine?.rating != null && theirs?.rating != null
        ? Math.abs(mine.rating - theirs.rating)
        : null;
    return { id: t.id, name: t.name, order: t.track_order, mine, theirs, theirsHidden: friend.hiddenTrackIds.has(t.id), gap };
  });
  const biggest = [...trackRows]
    .filter((r) => r.gap != null)
    .sort((x, y) => y.gap! - x.gap!)[0];

  const friendName = friendProfile?.display_name ?? "Friend";
  const hidden = compareHidden(pairings.find((p) => p.friend.id === friendId), friendName);

  if (hidden) {
    return (
      <Sleeve colors={a.cover_colors as CoverColors | null} back={`/album/${id}`} title={a.title} className="space-y-7">
        <CompareHeading cover={a.cover_image_url} title={a.title} album={`You and ${friendName}`} />
        <section className="card flex flex-col items-center gap-1 py-10 text-center">
          <h2>{hidden.title}</h2>
          <p className="text-sm text-balance wrap-anywhere text-muted">{hidden.body}</p>
          <Link href={`/album/${id}`} className={`btn mt-4 ${hidden.keepScoring ? "btn-primary" : "btn-outline"}`}>
            {hidden.keepScoring ? (myTR.size > 0 ? "Keep Scoring" : "Start Scoring") : "View Album"}
          </Link>
        </section>
      </Sleeve>
    );
  }

  // One album is too little for a taste match, so say how far apart the scores are.
  let gapSum = 0;
  let gapN = 0;
  for (const r of trackRows) {
    if (r.mine?.rating != null && r.theirs?.rating != null) {
      gapSum += Math.abs(r.mine.rating - r.theirs.rating);
      gapN += 1;
    }
  }
  // A small gap still shows as 0.1, so that 0.0 always means the same scores.
  const averageGap = gapN > 0 ? (gapSum > 0 ? Math.max(0.1, Math.round((gapSum / gapN) * 10) / 10) : 0) : null;

  return (
    <Sleeve colors={a.cover_colors as CoverColors | null} back={`/album/${id}`} title={a.title} className="space-y-7">
      <CompareHeading cover={a.cover_image_url} title={a.title} album="Your scores" detail={`next to ${friendName}’s`} />

      <div className="space-y-7">
        {averageGap != null ? (
          <p className="text-center text-sm text-balance text-muted">
            <span className="stat block">{averageGap.toFixed(1)}</span>
            {averageGap === 1 ? "point" : "points"} apart on average, over {gapN} {gapN === 1 ? "track" : "tracks"} you’ve both scored
          </p>
        ) : null}

        {/* Person headers */}
        <div className="grid grid-cols-2 gap-3">
          <PersonHeader
            name="You"
            avatarUrl={myProfile?.avatar_url}
            avatarName={myProfile?.display_name}
            overall={
              myRating?.overall_rating != null
                ? Number(myRating.overall_rating)
                : null
            }
          />
          <PersonHeader
            name={friendName}
            avatarUrl={friendProfile?.avatar_url}
            overall={
              friend.rating?.overall_rating != null
                ? Number(friend.rating.overall_rating)
                : null
            }
            hidden={friend.overallHidden}
          />
        </div>

        {!friend.hasData ? (
          <div className="card space-y-3 text-sm text-muted">
            <p>
              {`Nothing to compare yet: ${friendName} hasn't rated this album (or you're not friends).`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href={`/album/${id}`} className="btn btn-outline">
                View Album
              </Link>
              <Link
                href={`/friends/${friendId}`}
                className="btn btn-ghost"
              >
                See {friendName}&apos;s Profile
              </Link>
            </div>
          </div>
        ) : (
          <>
            <section className="space-y-2.5">
              <h2 className="px-1">Album Details</h2>
              <div className="grid grid-cols-2 gap-3">
                <DetailColumn rating={myRating} trackName={trackName} />
                <DetailColumn rating={friend.rating} trackName={trackName} />
              </div>
            </section>

            <section className="space-y-2.5">
              <h2 className="px-1">Tracks</h2>
              {biggest?.mine?.rating != null && biggest.theirs?.rating != null && biggest.gap! > 0 ? (
                <p className="px-1 text-sm text-muted">
                  Furthest apart on <span className="font-semibold text-ink">{biggest.name}</span>: you {trackScore(biggest.mine.rating)}, {friendName}{" "}
                  {trackScore(biggest.theirs.rating)}.
                </p>
              ) : null}
              {friend.hiddenTrackIds.size > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
                  <p className="text-sm text-muted">You see a track’s scores once you score it.</p>
                  <Link href={`/album/${id}`} className="btn btn-outline">
                    {friend.viewerHasScored ? "Keep Scoring" : "Start Scoring"}
                  </Link>
                </div>
              ) : null}
              <ol className="list-group">
                {trackRows.map((r) => (
                  <li key={r.id} className="px-4 py-3">
                    <p className="flex items-baseline gap-2.5">
                      <span className="text-sm text-muted tabular-nums">{r.order}</span>
                      <span className="min-w-0 flex-1 text-base font-medium break-words text-ink">{r.name}</span>
                      {r.gap != null && r.gap > 0 ? <span className="shrink-0 text-xs text-muted tabular-nums">{trackScore(r.gap)} apart</span> : null}
                    </p>
                    <div className="mt-1.5 grid grid-cols-2 gap-4">
                      <TrackSide side={r.mine} label="You" far={r.gap != null && r.gap >= 3} />
                      <TrackSide side={r.theirs} label={friendName} far={r.gap != null && r.gap >= 3} hidden={r.theirsHidden} />
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )}

        {/* Shared comments */}
        <section className="space-y-2.5">
          <h2 className="px-1">Comments</h2>
          <Comments
            targetType="album"
            targetId={a.id}
            revalidate={`/album/${id}/compare/${friendId}`}
          />
        </section>
      </div>
    </Sleeve>
  );
}
