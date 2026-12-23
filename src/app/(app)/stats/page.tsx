import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { AlbumScore, albumScore } from "@/components/AlbumScore";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatBars } from "@/components/StatBars";
import {
  computeRatingStats,
  type GroupStat,
  type StatsAlbumRow,
} from "@/lib/stats";
import { trackScore } from "@/lib/albumStory";
import { UnfinishedNote } from "@/components/UnfinishedNote";
import { loadTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "@/lib/finished";

export const metadata: Metadata = { title: "Stats" };

type RatingRow = {
  overall_rating: number | string | null;
  album: ({
    id: string;
    title: string;
    artist: string;
    genre: string | null;
    release_year: number | null;
  } & TrackTotal) | null;
};

export default async function StatsPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: ratingsData }, trackScores] = await Promise.all([
    supabase
      .from("ratings")
      .select("overall_rating, album:albums(id, title, artist, genre, release_year, tracks(count))")
      .eq("user_id", user.id),
    loadTrackScores(supabase, user.id),
  ]);

  // Averages and rankings only use albums with every track scored.
  const { finished, unfinished } = splitFinished((ratingsData ?? []) as unknown as RatingRow[], scoredPerAlbum(trackScores));
  const albums: StatsAlbumRow[] = finished
    .map((r) => ({
      albumId: r.album!.id,
      title: r.album!.title,
      artist: r.album!.artist,
      genre: r.album!.genre,
      releaseYear: r.album!.release_year,
      overall: r.overall_rating == null ? null : Number(r.overall_rating),
    }));
  const tracks = trackScores.map((t) => ({
    rating: Number(t.rating),
    replayValue: t.replay_value,
  }));

  const stats = computeRatingStats(albums, tracks);

  const headline = [
    { label: "Albums finished", value: String(stats.scoredAlbumCount) },
    { label: "Tracks rated", value: String(stats.trackCount) },
    { label: "Average album", value: albumScore(stats.albumAverage) },
    { label: "Median track", value: stats.trackMedian == null ? "–" : trackScore(stats.trackMedian) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader phoneBack="/" title="Stats" subtitle="How you rate, worked out from every score you’ve saved." />

      <dl className="card grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {headline.map((s) => (
          <div key={s.label}>
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className="mt-0.5 stat">{s.value}</dd>
          </div>
        ))}
      </dl>

      <UnfinishedNote count={unfinished.filter((r) => r.overall_rating != null).length} />

      {stats.scoredAlbumCount === 0 ? (
        <div className="card text-center text-sm text-muted">
          Score every track on an album and your stats will appear here.{" "}
          <Link href="/albums?scope=all" className="text-accent-ink hover:underline">
            Browse Albums
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Album Scores">
              <StatBars data={stats.albumDistribution} />
            </Panel>
            <Panel title="Track Scores">
              <StatBars data={stats.trackDistribution} />
            </Panel>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Average by Genre">
              <GroupTable rows={stats.byGenre} empty="Add genres to your albums to see this." />
            </Panel>
            <Panel title="Most-Rated Artists">
              <GroupTable rows={stats.topArtists} empty="No artists yet." />
            </Panel>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Average by Decade">
              <GroupTable rows={stats.byDecade} empty="Add release years to see this." />
            </Panel>
            <Panel title="Replay Value">
              {stats.replayValues.some((r) => r.value > 0) ? (
                <StatBars
                  data={stats.replayValues}
                  labelWidth="w-20"
                />
              ) : (
                <p className="text-sm text-muted">
                  Set replay value on tracks to see this.
                </p>
              )}
            </Panel>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Your Highest Scores">
              <AlbumList rows={stats.best} />
            </Panel>
            {stats.worst.length > 0 && (
              <Panel title="Your Lowest Scores">
                <AlbumList rows={stats.worst} />
              </Panel>
            )}
          </div>
        </>
      )}

      <section>
        <h2 className="mb-3 section-title">Your Data</h2>
        <div className="list-group">
          <a href="/api/export?format=csv" className="list-row text-accent-ink" download>Export as CSV</a>
          <a href="/api/export?format=xlsx" className="list-row text-accent-ink" download>Export as Excel</a>
        </div>
      </section>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-3 section-title">{title}</h2>
      {children}
    </section>
  );
}

function GroupTable({ rows, empty }: { rows: GroupStat[]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted">
          <th className="pb-1 font-medium">Name</th>
          <th className="pb-1 text-right pl-3 font-medium">Albums</th>
          <th className="pb-1 text-right pl-4 font-medium">Average</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-t-[0.5px] border-line">
            <td className="w-full max-w-0 truncate py-2 pr-2 text-ink" title={row.label}>
              {row.label}
            </td>
            <td className="py-2 text-right text-muted tabular-nums">{row.count}</td>
            <td className="py-2 text-right">
              <AlbumScore score={row.average} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AlbumList({ rows }: { rows: StatsAlbumRow[] }) {
  return (
    <ol className="-mx-2 -mb-2">
      {rows.map((row) => (
        <li key={row.albumId}>
          <Link href={`/album/${row.albumId}`} className="flex min-h-13 items-center justify-between gap-3 rounded-[0.875rem] px-2 py-1 transition-colors hover:bg-ivory">
            <span className="min-w-0">
              <span className="block truncate album-name text-sm">{row.title}</span>
              <span className="block truncate text-xs text-muted">{row.artist}</span>
            </span>
            <AlbumScore score={row.overall} className="text-lg" />
          </Link>
        </li>
      ))}
    </ol>
  );
}
