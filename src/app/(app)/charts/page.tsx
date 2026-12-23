import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CoverImage } from "@/components/CoverImage";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { ScoreBadge } from "@/components/ScoreBadge";
import { buildChart, chartFacets, parseChartScope, type ChartRow } from "@/lib/lists";
import { albumProgress, loadTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "@/lib/finished";
import { paginate } from "@/lib/paginate";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Charts" };

type RatingRow = {
  album_id: string;
  overall_rating: number | string;
  album: ({ id: string; title: string; artist: string; release_year: number | null; cover_image_url: string | null } & TrackTotal) | null;
};

function chip(active: boolean) {
  return cn("btn shrink-0 text-xs", active ? "btn-primary" : "btn-outline");
}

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
  const progress = new Map(unfinished.map((r) => [r.album_id, albumProgress(r.album!, scored).label]));
  const { decades, years } = chartFacets(rows);
  const heading =
    scope.kind === "all" ? "All-time" : scope.kind === "decade" ? `Best of the ${scope.value}` : `Best of ${scope.value}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Your top albums</p>
          <h1 className="font-serif text-3xl font-bold text-ink">Charts</h1>
          <p className="mt-1 text-sm text-muted">Your finished albums, ranked by score.</p>
        </div>
        <LibraryModeSwitch active="charts" />
      </header>

      <nav aria-label="Chart period" className="space-y-2">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Link href="/charts" aria-current={scope.kind === "all" ? "page" : undefined} className={chip(scope.kind === "all")}>
            All-time
          </Link>
          {decades.map(([decade, count]) => (
            <Link
              key={decade}
              href={`/charts?by=decade&value=${decade}`}
              aria-current={scope.kind === "decade" && scope.value === decade ? "page" : undefined}
              className={chip(scope.kind === "decade" && scope.value === decade)}
            >
              {decade} · {count}
            </Link>
          ))}
        </div>
        {years.length > 0 ? (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {years.map(([year, count]) => (
              <Link
                key={year}
                href={`/charts?by=year&value=${year}`}
                aria-current={scope.kind === "year" && scope.value === year ? "page" : undefined}
                className={chip(scope.kind === "year" && scope.value === year)}
              >
                {year} · {count}
              </Link>
            ))}
          </div>
        ) : null}
      </nav>

      {error ? (
        <p role="status" className="rounded-xl bg-accent-soft p-5 text-sm text-accent">Your charts couldn’t load. Reload to try again.</p>
      ) : chart.length === 0 ? (
        <section className="surface-panel p-7 text-center">
          <h2 className="font-serif text-xl font-semibold text-ink">No finished albums here yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">Score every track on an album and it appears in your charts.</p>
        </section>
      ) : (
        <section aria-labelledby="chart-heading" className="space-y-2">
          <h2 id="chart-heading" className="font-serif text-lg font-semibold text-ink">{heading}</h2>
          <ol className="surface-panel divide-y divide-line">
            {chart.map((row, index) => (
              <li key={row.album_id} className="flex items-center gap-3 p-3">
                <span className="w-8 shrink-0 text-center font-serif text-xl font-bold text-ink tabular-nums">{index + 1}</span>
                <CoverImage url={row.cover_image_url} alt="" className="h-12 w-12 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <Link href={`/album/${row.album_id}`} className="block truncate text-sm font-medium text-ink hover:text-accent">
                    {row.title}
                  </Link>
                  <p className="truncate text-xs text-muted">
                    {row.artist}
                    {row.release_year ? ` · ${row.release_year}` : ""}
                  </p>
                </div>
                <ScoreBadge tier score={row.score} className="shrink-0 text-sm" />
              </li>
            ))}
          </ol>
        </section>
      )}

      {stillScoring.length > 0 ? (
        <section aria-labelledby="still-scoring-heading" className="space-y-2">
          <h2 id="still-scoring-heading" className="font-serif text-lg font-semibold text-ink">Still scoring</h2>
          <p className="text-sm text-muted">These join the ranking once every track has a score.</p>
          <ul className="surface-panel divide-y divide-line">
            {stillScoring.map((row) => (
              <li key={row.album_id} className="flex items-center gap-3 p-3">
                <CoverImage url={row.cover_image_url} alt="" className="h-12 w-12 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <Link href={`/album/${row.album_id}`} className="block truncate text-sm font-medium text-ink hover:text-accent">
                    {row.title}
                  </Link>
                  <p className="truncate text-xs text-muted">{row.artist}</p>
                </div>
                <span className="shrink-0 text-xs text-muted tabular-nums">{progress.get(row.album_id)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
