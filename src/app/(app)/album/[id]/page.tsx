import type { Metadata } from "next";
import { albumTitle, getAlbumHeading, titled } from "@/lib/page-metadata";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/Avatar";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { ScoreBadge } from "@/components/ScoreBadge";
import { TrackRatingTable } from "@/components/TrackRatingTable";
import type { CommentRow } from "@/components/CommentsThread";
import { RatingMetaForm } from "@/components/RatingMetaForm";
import { Comments } from "@/components/Comments";
import { AlbumActionsMenu } from "@/components/AlbumActionsMenu";
import { AlbumLibraryStatus } from "@/components/AlbumLibraryStatus";
import { ListeningQueueControl } from "@/components/ListeningQueueControl";
import { ListenLog, type ListenRow } from "@/components/ListenLog";
import type { QueueStatus } from "@/lib/listening-queue";
import { IconHeart, IconMoon } from "@/components/icons";
import { formatDate, formatScore } from "@/lib/utils";
import { averageScore, formatRuntime, ratingProgress, scoreTier, weightedAverage } from "@/lib/scoreTier";
import type {
  Album,
  CoverColors,
  Rating,
  ReplayValue,
  Track,
  TrackRating,
} from "@/lib/types";

type OtherRater = {
  user_id: string;
  overall_rating: number | null;
  profiles: { display_name: string | null; avatar_url: string | null } | null;
};

type AlbumWithCreator = Album & {
  profiles: { display_name: string | null; avatar_url: string | null } | null;
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return titled(albumTitle(await getAlbumHeading(id)));
}

export default async function AlbumDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: album } = await supabase
    .from("albums")
    .select("*, profiles!albums_created_by_fkey(display_name, avatar_url)")
    .eq("id", id)
    .maybeSingle();
  if (!album) notFound();
  const a = album as unknown as AlbumWithCreator;

  const { data: tracksData } = await supabase
    .from("tracks")
    .select("*")
    .eq("album_id", id)
    .order("track_order");
  const tracks = (tracksData ?? []) as Track[];
  const trackIds = tracks.map((t) => t.id);

  const { data: myRatingData } = await supabase
    .from("ratings")
    .select("*")
    .eq("album_id", id)
    .eq("user_id", user!.id)
    .maybeSingle();
  const myRating = (myRatingData as Rating | null) ?? null;
  const { data: listensData } = await supabase
    .from("listens")
    .select("id, listened_on, relisten, note, score, created_at")
    .eq("album_id", id)
    .eq("user_id", user!.id)
    .order("listened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(100);
  const myListens = ((listensData ?? []) as ListenRow[]).map((l) => ({
    ...l,
    score: l.score != null ? Number(l.score) : null,
  }));
  const { data: queueEntry } = await supabase.from("album_listening_queue").select("status").eq("user_id", user!.id).eq("album_id", id).maybeSingle();

  let myTrackRatings: TrackRating[] = [];
  if (trackIds.length > 0) {
    const { data } = await supabase
      .from("track_ratings")
      .select("*")
      .eq("user_id", user!.id)
      .in("track_id", trackIds);
    myTrackRatings = (data ?? []) as TrackRating[];
  }
  const trMap = new Map(myTrackRatings.map((tr) => [tr.track_id, tr]));

  // Friends' per-track scores (RLS returns only accepted friends / public).
  type FriendTR = {
    track_id: string;
    rating: number | string;
    profiles: { display_name: string | null; avatar_url: string | null } | null;
  };
  let friendTrackRatings: FriendTR[] = [];
  if (trackIds.length > 0) {
    const { data } = await supabase
      .from("track_ratings")
      .select("track_id, rating, profiles(display_name, avatar_url)")
      .in("track_id", trackIds)
      .neq("user_id", user!.id);
    friendTrackRatings = (data ?? []) as unknown as FriendTR[];
  }
  const friendScoreMap = new Map<
    string,
    { name: string | null; avatar: string | null; score: number }[]
  >();
  for (const ftr of friendTrackRatings) {
    const arr = friendScoreMap.get(ftr.track_id) ?? [];
    arr.push({
      name: ftr.profiles?.display_name ?? null,
      avatar: ftr.profiles?.avatar_url ?? null,
      score: Number(ftr.rating),
    });
    friendScoreMap.set(ftr.track_id, arr);
  }

  // Track-level comments for every track on this album, in one query.
  const commentsByTrack = new Map<string, CommentRow[]>();
  if (trackIds.length > 0) {
    const { data } = await supabase
      .from("comments")
      .select("id, body, created_at, user_id, target_id, author:profiles(display_name, avatar_url)")
      .eq("target_type", "track")
      .in("target_id", trackIds)
      .order("created_at", { ascending: true });
    for (const row of (data ?? []) as unknown as (CommentRow & { target_id: string })[]) {
      const list = commentsByTrack.get(row.target_id) ?? [];
      list.push(row);
      commentsByTrack.set(row.target_id, list);
    }
  }
  const { data: viewerProfile } = await supabase
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", user!.id)
    .maybeSingle();
  const viewer = {
    id: user!.id,
    name: (viewerProfile?.display_name as string | null) ?? null,
    avatar: (viewerProfile?.avatar_url as string | null) ?? null,
  };

  const { data: othersData } = await supabase
    .from("ratings")
    .select("user_id, overall_rating, profiles(display_name, avatar_url)")
    .eq("album_id", id)
    .neq("user_id", user!.id);
  const others = (othersData ?? []) as unknown as OtherRater[];

  const tableTracks = tracks.map((t) => {
    const tr = trMap.get(t.id);
    return {
      id: t.id,
      name: t.name,
      order: t.track_order,
      rating: tr?.rating != null ? Number(tr.rating) : null,
      replay: (tr?.replay_value ?? null) as ReplayValue | null,
      notes: tr?.notes ?? null,
      friends: friendScoreMap.get(t.id) ?? [],
      comments: commentsByTrack.get(t.id) ?? [],
    };
  });

  const progress = ratingProgress(
    tableTracks.filter((t) => t.rating != null).length,
    tableTracks.length,
  );
  const weighted = weightedAverage(
    tracks.map((t) => ({ rating: trMap.get(t.id)?.rating != null ? Number(trMap.get(t.id)!.rating) : null, durationMs: t.duration_ms })),
  );
  const runtimeMs =
    tracks.length > 0 && tracks.every((t) => t.duration_ms)
      ? tracks.reduce((sum, t) => sum + (t.duration_ms ?? 0), 0)
      : null;
  const friendScores = others
    .map((o) => (o.overall_rating != null ? Number(o.overall_rating) : null))
    .filter((s): s is number => s != null);
  const friendAverage = averageScore(friendScores);
  const myOverall =
    myRating?.overall_rating != null ? Number(myRating.overall_rating) : null;

  const isOwner = a.created_by === user!.id;
  const isInMyLibrary = myRating !== null || myTrackRatings.length > 0;
  const favName = tracks.find((t) => t.id === myRating?.favorite_track_id)?.name;
  const leastName = tracks.find(
    (t) => t.id === myRating?.least_favorite_track_id,
  )?.name;

  // Apple-Music-style tint from the cover art (falls back to a warm neutral).
  const colors = (a.cover_colors as CoverColors | null) ?? null;
  const bg = colors?.bg ?? "#3a3632";
  const heroText = colors?.text ?? "#ffffff";
  const accent = colors?.accent ?? "#f4d9cc";
  // A contained color card floating on the cream page, rather than a full-bleed
  // gradient fading into a (now light) background. Subtle top-down darkening
  // adds depth while keeping heroText/accent contrast intact.
  const heroGradient = `linear-gradient(165deg, ${bg} 0%, ${bg} 55%, rgba(0,0,0,0.14) 100%)`;
  const chipStyle = { color: heroText, borderColor: `${heroText}33` };

  return (
    <div className="space-y-8">
      {/* Cover-tinted hero card */}
      <div
        className="relative overflow-hidden rounded-2xl px-4 pt-10 pb-8 shadow-[0_8px_24px_rgba(38,37,33,0.16)]"
        style={{ background: heroGradient }}
      >
        <div
          className="absolute top-3 left-4 flex items-center gap-2 rounded-full border bg-black/15 py-1 pr-2.5 pl-1 backdrop-blur-sm"
          style={chipStyle}
        >
          <Avatar
            url={a.profiles?.avatar_url}
            name={isOwner ? "You" : a.profiles?.display_name}
            size={22}
          />
          <span className="text-xs">
            Added by{" "}
            <span className="font-medium">
              {isOwner
                ? "you"
                : a.profiles?.display_name?.trim() || "another member"}
            </span>
          </span>
        </div>
        <div className="absolute top-3 right-4">
          <AlbumActionsMenu albumId={a.id} title={a.title} isOwner={isOwner} />
        </div>
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          <CoverImage
            url={a.cover_image_url}
            alt={a.title}
            sizes={COVER_SIZES.hero}
            priority
            className="aspect-square w-44 rounded-2xl shadow-2xl sm:w-56"
          />
          <h1
            className="mt-4 text-2xl font-bold sm:text-3xl"
            style={{ color: heroText }}
          >
            {a.title}
          </h1>
          <p
            className="text-base sm:text-lg"
            style={{ color: heroText, opacity: 0.75 }}
          >
            {a.artist}
          </p>

          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {a.release_year && (
              <span
                className="rounded-full border bg-white/10 px-2.5 py-0.5 text-xs"
                style={chipStyle}
              >
                {a.release_year}
              </span>
            )}
            {a.genre && (
              <span
                className="rounded-full border bg-white/10 px-2.5 py-0.5 text-xs"
                style={chipStyle}
              >
                {a.genre}
              </span>
            )}
            {runtimeMs != null && (
              <span
                className="rounded-full border bg-white/10 px-2.5 py-0.5 text-xs"
                style={chipStyle}
              >
                {tracks.length} tracks · {formatRuntime(runtimeMs)}
              </span>
            )}
          </div>

          <div className="mt-5">
            {myOverall != null ? (
              <>
                <div
                  className="text-5xl font-bold tabular-nums"
                  style={{ color: accent }}
                >
                  {formatScore(myOverall)}
                </div>
                <div
                  className="mt-0.5 text-base font-semibold"
                  style={{ color: heroText }}
                >
                  {scoreTier(myOverall)}
                </div>
                <div
                  className="text-[10px] tracking-widest uppercase"
                  style={{ color: heroText, opacity: 0.6 }}
                >
                  Your overall
                </div>
                {weighted != null && (
                  <div
                    className="mt-1 text-xs tabular-nums"
                    style={{ color: heroText, opacity: 0.75 }}
                    title="Each track counts in proportion to its length"
                  >
                    Length-weighted: <span className="font-semibold">{formatScore(weighted)}</span>
                  </div>
                )}
                {!progress.complete && (
                  <div
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border bg-black/15 px-2.5 py-0.5 text-xs"
                    style={chipStyle}
                  >
                    <span className="font-semibold">Draft</span>
                    <span style={{ opacity: 0.8 }}>· {progress.label}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm" style={{ color: heroText, opacity: 0.6 }}>
                Not rated yet — rate the tracks below
              </div>
            )}
            {friendAverage != null && (
              <div
                className="mt-3 text-sm tabular-nums"
                style={{ color: heroText, opacity: 0.8 }}
              >
                Friends: <span className="font-semibold">{formatScore(friendAverage)}</span>{" "}
                {scoreTier(friendAverage)} ({friendScores.length}{" "}
                {friendScores.length === 1 ? "friend" : "friends"})
              </div>
            )}
          </div>

          {(myRating?.first_listen_date || favName || leastName) && (
            <div
              className="mt-3 space-y-0.5 text-sm"
              style={{ color: heroText, opacity: 0.8 }}
            >
              {myRating?.first_listen_date && (
                <div>First listen: {formatDate(myRating.first_listen_date)}</div>
              )}
              {favName && (
                <div className="flex items-center justify-center gap-1.5">
                  <IconHeart size={14} />
                  <span style={{ opacity: 0.7 }}>Favourite:</span> {favName}
                </div>
              )}
              {leastName && (
                <div className="flex items-center justify-center gap-1.5">
                  <IconMoon size={14} />
                  <span style={{ opacity: 0.7 }}>Least favourite:</span>{" "}
                  {leastName}
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      <div className="mx-auto max-w-4xl space-y-8">
        <section aria-label="Your listening queue" className="surface-panel p-4 sm:p-5"><ListeningQueueControl albumId={id} initialStatus={(queueEntry?.status as QueueStatus) ?? null} rated={myRating?.overall_rating != null}/></section>
        <AlbumLibraryStatus
          isInMyLibrary={isInMyLibrary}
          friends={others.map((other) => ({
            name: other.profiles?.display_name ?? null,
            avatarUrl: other.profiles?.avatar_url ?? null,
          }))}
        />

        {/* Friends who also rated */}
        {others.length > 0 && (
          <section>
            <div className="mb-2 flex items-center justify-between gap-3">
              <h2 className="text-[13px] font-medium text-muted">Also rated by</h2>
              {others.length >= 2 ? (
                <Link href={`/album/${id}/group`} className="text-sm text-accent hover:underline">
                  Compare as a group →
                </Link>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {others.map((o) => (
                <Link
                  key={o.user_id}
                  href={`/album/${id}/compare/${o.user_id}`}
                  className="surface-item flex items-center gap-2 px-3 py-2 hover:bg-ivory"
                >
                  <Avatar
                    url={o.profiles?.avatar_url}
                    name={o.profiles?.display_name}
                    size={28}
                  />
                  <span className="text-sm text-body">
                    {o.profiles?.display_name ?? "Friend"}
                  </span>
                  <ScoreBadge
                    tier
                    score={
                      o.overall_rating != null ? Number(o.overall_rating) : null
                    }
                  />
                  <span className="text-xs text-accent">compare →</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Editable track ratings */}
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-ink">
            Your track ratings
          </h2>
          {tracks.length === 0 ? (
            <p className="text-sm text-muted">This album has no tracks yet.</p>
          ) : (
            <div className="card">
              <TrackRatingTable
                albumId={a.id}
                tracks={tableTracks}
                viewer={viewer}
                revalidate={`/album/${a.id}`}
              />
              <p className="mt-2 text-xs text-muted">
                Your overall updates automatically as you rate tracks.
              </p>
            </div>
          )}
        </section>

        {/* Listening diary */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-ink">
              Your listens{myListens.length > 0 ? ` (${myListens.length})` : ""}
            </h2>
            <Link href="/diary" className="text-xs text-accent hover:underline">
              Open diary →
            </Link>
          </div>
          <ListenLog albumId={a.id} listens={myListens} />
        </section>

        {/* Album-level details */}
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-ink">
            Your album details
          </h2>
          <RatingMetaForm albumId={a.id} tracks={tracks} rating={myRating} />
        </section>

        {/* Comments */}
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-ink">Comments</h2>
          <div className="card">
            <Comments
              targetType="album"
              targetId={a.id}
              revalidate={`/album/${a.id}`}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
