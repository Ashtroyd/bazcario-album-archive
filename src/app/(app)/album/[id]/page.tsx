import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { AlbumActionsMenu } from "@/components/AlbumActionsMenu";
import { Comments } from "@/components/Comments";
import { ListeningQueueControl } from "@/components/ListeningQueueControl";
import { ListenLog } from "@/components/ListenLog";
import { RatingMetaForm } from "@/components/RatingMetaForm";
import { AlbumSheet } from "@/components/album/AlbumSheet";
import { Sleeve } from "@/components/album/Sleeve";
import { MAX_COLUMNS } from "@/components/album/TrackLine";
import type { SheetTrack } from "@/components/album/types";
import { loadAlbumPage } from "@/lib/album-page-data";
import { getMyProfile, requireUser } from "@/lib/auth";
import { formatRuntime } from "@/lib/scoreTier";
import { createClient } from "@/lib/supabase/server";

/** Room for a column per friend, so a table with few of them isn't stretched. */
function sheetWidth(friends: number) {
  if (friends < 2 || friends > MAX_COLUMNS) return "48rem";
  return friends < 4 ? "54rem" : "60rem";
}

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const supabase = await createClient();
  const [data, profile] = await Promise.all([loadAlbumPage(supabase, user.id, id), getMyProfile()]);
  if (!data) notFound();
  if (!profile) redirect("/login");

  const { album, tracks, friends, pairings, canRateTogether, myRating, myScores, readAt, trackComments, listens, queueStatus } = data;
  const isOwner = album.created_by === user.id;
  const unscored = myScores.every((s) => s.rating == null);

  const runtimeMs = tracks.length > 0 && tracks.every((t) => t.duration_ms != null)
    ? tracks.reduce((sum, t) => sum + Number(t.duration_ms), 0)
    : null;
  const facts = [album.release_year, album.genre, runtimeMs != null ? formatRuntime(runtimeMs) : null].filter(Boolean).join(", ");

  const sheetTracks: SheetTrack[] = tracks.map((t, i) => ({
    id: t.id,
    name: t.name,
    order: t.track_order,
    durationMs: t.duration_ms ?? null,
    mine: { rating: myScores[i].rating, replay: myScores[i].replay, notes: myScores[i].notes ?? "" },
    earlier: myScores[i].earlier,
    comments: trackComments.filter((c) => c.target_id === t.id),
  }));

  return (
    <Sleeve
      colors={album.cover_colors}
      back="/albums"
      title={album.title}
      actions={<AlbumActionsMenu albumId={album.id} title={album.title} isOwner={isOwner} canRateTogether={canRateTogether} />}
      width={sheetWidth(friends.length)}
      className="space-y-8 md:space-y-10"
    >
      <AlbumSheet
        key={tracks.map((t) => t.id).join()}
        album={{ id: album.id, title: album.title, artist: album.artist, cover: album.cover_image_url, facts }}
        tracks={sheetTracks}
        readAt={readAt}
        friends={friends}
        pairings={pairings}
        viewer={{ id: user.id, name: profile.display_name, avatar: profile.avatar_url }}
        queue={unscored ? <ListeningQueueControl albumId={id} initialStatus={queueStatus} /> : null}
      />

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:gap-x-6">
        <section id="notes" className="min-w-0 space-y-2.5">
          <h2 className="px-1">Your Notes</h2>
          <RatingMetaForm albumId={album.id} tracks={tracks} rating={myRating} />
        </section>
        <section id="listens" className="min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-1">
            <h2>Your Listens{listens.length > 0 ? ` (${listens.length})` : ""}</h2>
            <Link href="/diary" className="see-all">Open Diary</Link>
          </div>
          <ListenLog albumId={album.id} listens={listens} />
        </section>
      </div>

      <section className="space-y-2.5">
        <h2 className="px-1">Comments</h2>
        <Suspense fallback={<div className="skeleton h-24 rounded-card" />}>
          <Comments targetType="album" targetId={album.id} revalidate={`/album/${album.id}`} />
        </Suspense>
      </section>

      <p className="text-center text-sm text-muted">
        Added by {isOwner ? "you" : album.profiles?.display_name?.trim() || "another member"}
      </p>
    </Sleeve>
  );
}
