import Link from "next/link";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { AlbumActionsMenu } from "@/components/AlbumActionsMenu";
import { Comments } from "@/components/Comments";
import { ListeningQueueControl } from "@/components/ListeningQueueControl";
import { ListenLog } from "@/components/ListenLog";
import { RatingMetaForm } from "@/components/RatingMetaForm";
import { AlbumSheet } from "@/components/album/AlbumSheet";
import type { SheetTrack } from "@/components/album/types";
import { loadAlbumPage } from "@/lib/album-page-data";
import { getMyProfile, requireUser } from "@/lib/auth";
import { coverTint } from "@/lib/coverTint";
import { formatRuntime } from "@/lib/scoreTier";
import { createClient } from "@/lib/supabase/server";

export default async function AlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const supabase = await createClient();
  const [data, profile] = await Promise.all([loadAlbumPage(supabase, user.id, id), getMyProfile()]);
  if (!data) notFound();
  if (!profile) redirect("/login");

  const { album, tracks, friends, myRating, myScores, trackComments, listens, queueStatus } = data;
  const isOwner = album.created_by === user.id;
  const unscored = myScores.every((s) => s.rating == null);
  const tint = coverTint(album.cover_colors);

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
    <div className="sleeve space-y-10">
      {/* Two numbers worked out from the cover; globals.css turns them into colours. */}
      <style>{`body{--hue:${tint.hue};--tint:${tint.strength}}`}</style>

      <AlbumSheet
        key={tracks.map((t) => t.id).join()}
        album={{ id: album.id, title: album.title, artist: album.artist, cover: album.cover_image_url, facts }}
        tracks={sheetTracks}
        friends={friends}
        viewer={{ id: user.id, name: profile.display_name, avatar: profile.avatar_url }}
        menu={<AlbumActionsMenu albumId={album.id} title={album.title} isOwner={isOwner} />}
        queue={unscored ? <ListeningQueueControl albumId={id} initialStatus={queueStatus} /> : null}
      />

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-x-16">
        <section id="notes" className="min-w-0 space-y-3">
          <h2>Your notes</h2>
          <RatingMetaForm albumId={album.id} tracks={tracks} rating={myRating} />
        </section>
        <div className="min-w-0 space-y-10">
          <section id="listens" className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <h2>Your listens{listens.length > 0 ? ` (${listens.length})` : ""}</h2>
              <Link href="/diary" className="content-center text-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-current max-sm:min-h-11">
                Open diary
              </Link>
            </div>
            <ListenLog albumId={album.id} listens={listens} />
          </section>
          <section className="space-y-3">
            <h2>Comments</h2>
            <Suspense fallback={<div className="h-24 animate-pulse bg-ivory motion-reduce:animate-none" />}>
              <Comments targetType="album" targetId={album.id} revalidate={`/album/${album.id}`} />
            </Suspense>
          </section>
        </div>
      </div>

      <p className="text-center text-sm text-muted">
        Added by {isOwner ? "you" : album.profiles?.display_name?.trim() || "another member"}
      </p>
    </div>
  );
}
