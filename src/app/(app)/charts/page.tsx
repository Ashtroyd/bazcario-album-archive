import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChartPeriod } from "@/components/ChartPeriod";
import { CoverImage } from "@/components/CoverImage";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { ScoreStack } from "@/components/ScoreBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { buildChart, chartFacets, parseChartScope, type ChartRow } from "@/lib/lists";
import { albumProgress, loadTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "@/lib/finished";
import { paginate } from "@/lib/paginate";
import { scoreTier } from "@/lib/scoreTier";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Charts" };

type RatingRow = {
  album_id: string;
  overall_rating: number | string;
  album: ({ id: string; title: string; artist: string; release_year: number | null; cover_image_url: string | null } & TrackTotal) | null;
};

export default async function ChartsPage({ searchParams }: { searchParams: Promise<{ by?: string; value?: string }> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [ratings, trackScores] = await Promise.all([
    paginate<RatingRow>((from, to) =>
      supabase
        .from("ratings")
        .select("album_id, overall_rating, album:albums(id, title, artist, release_year, cover_image_url, tracks(count))")
        .eq("user_id", user.id)
        .not("overall_rating", "is", null)
        .order("id")
        .range(from, to),
    ),
    loadTrackScores(supabase, user.id),
  ]).catch(() => [null, null]);
  const error = !ratings || !trackScores;
  const scored = scoredPerAlbum(trackScores ?? []);
  const { finished, unfinished } = splitFinished(ratings ?? [], scored);
  const toRow = (r: RatingRow): ChartRow => ({
    album_id: r.album_id,
    score: Number(r.overall_rating),
    title: r.album!.title,
    artist: r.album!.artist,
    release_year: r.album!.release_year,
    cover_image_url: r.album!.cover_image_url,
  });
  const rows = finished.map(toRow);

  const scope = parseChartScope(sp.by, sp.value);
  const chart = buildChart(rows, scope);
  const stillScoring = buildChart(unfinished.map(toRow), scope);
  const progress = new Map(unfinished.map((r) => [r.album_id, albumProgress(r.album!, scored)]));
  const { decades, years } = chartFacets(rows);
  const heading =
    scope.kind === "all" ? "Top Albums" : scope.kind === "decade" ? `Best of the ${scope.value}` : `Best of ${scope.value}`;

  return (
    <div className="mx-auto max-w-3xl lg:mx-0 space-y-4 lg:space-y-5">
      <PageHeader title="Charts" subtitle="Your finished albums, ranked by score." />
      <LibraryModeSwitch active="charts" />

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id="chart-heading" className="px-1 section-title">{heading}</h2>
        {decades.length > 0 || scope.kind !== "all" ? (
          <ChartPeriod current={scope.kind === "all" ? "all" : `${scope.kind}:${scope.value}`} decades={decades} years={years} />
        ) : null}
      </div>

      {error ? (
        <p role="status" className="notice" data-tone="bad">Your charts couldn’t load. Reload to try again.</p>
      ) : chart.length === 0 ? (
        <section className="surface-panel px-6 py-9 text-center">
          <h3 className="section-title">No Finished Albums Here Yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">Score every track on an album and it appears in your charts.</p>
        </section>
      ) : (
          <ol aria-labelledby="chart-heading" className="list-group [--row-inset:7.25rem]">
            {chart.map((row, index) => (
              <li key={row.album_id}>
                <Link href={`/album/${row.album_id}`} className="list-row flex-wrap">
                  <span className="w-7 shrink-0 text-center text-xl font-semibold tabular-nums">{index + 1}</span>
                  <Album row={row} />
                  <ScoreStack score={row.score} note={scoreTier(row.score)} />
                </Link>
              </li>
            ))}
          </ol>
      )}

      {stillScoring.length > 0 ? (
        <section aria-labelledby="still-scoring-heading" className="space-y-2.5 pt-1.5">
          <div className="px-1">
            <h2 id="still-scoring-heading" className="section-title">Still Scoring</h2>
            <p className="text-sm text-muted">These join the ranking once every track has a score.</p>
          </div>
          <ul className="list-group [--row-inset:4.75rem]">
            {stillScoring.map((row) => {
              const done = progress.get(row.album_id);
              return (
                <li key={row.album_id}>
                  <Link href={`/album/${row.album_id}`} className="list-row flex-wrap">
                    <Album row={row} />
                    <ScoreStack score={row.score} settled={false} note={done ? `${done.rated} of ${done.total}` : null} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function Album({ row }: { row: ChartRow }) {
  return (
    <>
      <CoverImage url={row.cover_image_url} alt="" className="size-12 shrink-0" />
      <span className="min-w-20 flex-1">
        <span title={row.title} className="album-name block truncate text-base lg:text-sm">{row.title}</span>
        <span className="block truncate text-sm text-muted lg:text-xs">{[row.artist, row.release_year].filter(Boolean).join(", ")}</span>
      </span>
    </>
  );
}
