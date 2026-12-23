import { CoverImage } from "@/components/CoverImage";
import type { Metadata } from "next";
import Link from "next/link";
import { ActivityHeatmap } from "@/components/ActivityHeatmap";
import { albumScore, scoreGap } from "@/components/AlbumScore";
import { COVER_SIZES } from "@/components/CoverImage";
import { IconChevronRight } from "@/components/icons";
import { TrackBars } from "@/components/library/TrackBars";
import { RecapShareCard } from "@/components/RecapShareCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireUser } from "@/lib/auth";
import { recapLabel } from "@/lib/recap-month";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { loadYearRecap } from "@/lib/year-recap-data";
import {
  biggestDisagreement,
  dailyCounts,
  heatmapWeeks,
  inScope,
  kindestHarshest,
  monthlyCounts,
  parseRecapScope,
  ratingAge,
  scoredAlbums,
  streaks,
  TOP_ALBUMS,
  topGenre,
} from "@/lib/yearRecap";
import { UnfinishedNote } from "@/components/UnfinishedNote";
import { AlbumTile } from "../AlbumTile";
import { cardCover } from "../card-cover";

export const metadata: Metadata = { title: "Year in Music" };

export default async function YearRecapPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const scope = parseRecapScope((await searchParams).year);
  const user = await requireUser();
  const client = await createClient();
  let data: Awaited<ReturnType<typeof loadYearRecap>> | null = null;
  try {
    data = await loadYearRecap(client, user.id, scope);
  } catch {
    console.error(JSON.stringify({ event: "year_recap_load_failed" }));
  }

  const isAll = scope.kind === "all";
  const heading = isAll ? "Your All-Time Archive" : `Your ${scope.year} in Music`;
  const scopeLabel = isAll ? "All time" : String(scope.year);

  if (!data) {
    return (
      <div className="space-y-6">
        <Header heading={heading} years={[]} active={scopeLabel} />
        <section role="status" className="card">
          <p>Your recap couldn’t load.</p>
          <a href={`/recap/year?year=${isAll ? "all" : scope.year}`} className="btn btn-outline mt-3">Try Again</a>
        </section>
      </div>
    );
  }

  const albums = scoredAlbums(data.ratings, scope);
  const average = albums.length ? albums.reduce((n, a) => n + a.score, 0) / albums.length : null;
  const age = ratingAge(albums);
  const { kindest, harshest } = kindestHarshest(albums);
  const genre = topGenre(albums);
  const counts = dailyCounts(data.activityDates);
  const weeks = heatmapWeeks(counts, data.range.start, data.range.end);
  const months = monthlyCounts(counts, data.range.start, data.range.end);
  const { activeDays, longest } = streaks(counts);
  const split = biggestDisagreement(albums, data.friendRows, data.people);
  const { bars } = data;
  const top = albums.slice(0, TOP_ALBUMS);
  const heatSummary = `${activeDays} active ${activeDays === 1 ? "day" : "days"} ${isAll ? "in the last 52 weeks" : `in ${scope.year}`}, longest streak ${longest} ${longest === 1 ? "day" : "days"}.`;
  // A year is named by its heading; all-time months need theirs too.
  const monthName = (month: string) => (isAll ? recapLabel(month) : recapLabel(month).split(" ")[0]);

  const facts: { label: string; value: string; detail: string }[] = [];
  if (age != null) facts.push({ label: "Rating Age", value: String(age), detail: "Average release year, weighted by your scores" });
  if (kindest) facts.push({ label: "Kindest Month", value: monthName(kindest.month), detail: `${albumScore(kindest.average)} average over ${kindest.count} albums` });
  if (harshest) facts.push({ label: "Toughest Month", value: monthName(harshest.month), detail: `${albumScore(harshest.average)} average over ${harshest.count} albums` });
  if (genre) facts.push({ label: "Most Rated Genre", value: genre.genre, detail: `${genre.count} albums` });
  if (longest > 1) facts.push({ label: "Longest Streak", value: `${longest} days`, detail: isAll ? "In the last 52 weeks" : "In a row with a score or listen" });

  return (
    <div className="space-y-6">
      <Header heading={heading} years={data.years} active={scopeLabel} />
      {/* On phones the picture comes straight after the top albums; on wide screens it sits beside everything. */}
      <div className="grid grid-cols-1 items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-8">
          <section className="card">
            <h2 className="section-title">
              {albums.length ? `${albums.length} ${albums.length === 1 ? "Album" : "Albums"} on Record` : isAll ? "Your Archive Starts Here" : "A Quiet Year so Far"}
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Average score" value={albumScore(average)} />
              <Stat label="Tracks scored" value={data.tracksRated.toLocaleString("en-GB")} />
              <Stat label="Listens logged" value={data.listenCount.toLocaleString("en-GB")} />
              <Stat label="Active days" value={activeDays.toLocaleString("en-GB")} />
            </dl>
            <UnfinishedNote count={data.unfinished.filter((r) => inScope(r.updated_at, scope)).length} className="mt-4" />
          </section>

          <section>
            <h2 className="mb-3 section-title">{isAll ? "Your Highest Scores Ever" : "Top Albums of the Year"}</h2>
            {top.length ? (
              <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
                {top.map((a, i) => (
                  <li key={a.album_id} className={cn("min-w-0", i === 0 && "col-span-2 sm:row-span-2")}>
                    <AlbumTile
                      id={a.album_id}
                      title={a.album.title}
                      artist={a.album.artist}
                      cover={a.album.cover_image_url}
                      score={a.score}
                      large={i === 0}
                      sizes={i === 0 ? "(max-width: 639px) 92vw, 352px" : COVER_SIZES.tile}
                    />
                    {bars.has(a.album_id) ? <TrackBars album={bars.get(a.album_id)!} className="pt-2" /> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="card text-sm text-muted">Score every track on an album to see it here.</p>
            )}
          </section>
        </div>

        <div className="mx-auto w-full max-w-md lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <RecapShareCard
            name={scopeLabel}
            card={{
              title: scopeLabel,
              kicker: isAll ? "Recap" : "Year in Music",
              summary: albums.length ? `${albums.length} ${albums.length === 1 ? "album" : "albums"}, ${albumScore(average)} average` : "No finished albums yet",
              note: [kindest ? `Kindest month: ${monthName(kindest.month)}` : null, genre ? `Most rated: ${genre.genre}` : null].filter(Boolean).join(" · "),
              albums: top.map((a) => ({ title: a.album.title, artist: a.album.artist, score: albumScore(a.score), cover: cardCover(a.album.cover_image_url), bars: bars.get(a.album_id) ?? null })),
            }}
          />
        </div>

        <div className="min-w-0 space-y-8">
          {facts.length > 0 ? (
            <section>
              <h2 className="mb-3 section-title">Highlights</h2>
              <dl className="list-group">
                {facts.map((f) => (
                  <div key={f.label} className="list-row justify-between">
                    <dt className="min-w-0">
                      <span className="block text-base dense:text-sm">{f.label}</span>
                      <span className="block text-xs text-muted">{f.detail}</span>
                    </dt>
                    <dd className="max-w-[50%] shrink-0 text-right text-lg font-bold tracking-[-0.015em] wrap-break-word tabular-nums">{f.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}

          <section>
            <h2 className="mb-3 section-title">When You Listened</h2>
            <div className="card space-y-4">
              <p className="text-sm text-muted">{activeDays ? `${heatSummary} Counts track scores and logged listens.` : "Your track scores and logged listens will show here, month by month."}</p>
              {activeDays ? <>
              <ActivityHeatmap weeks={weeks} months={months} summary={heatSummary} />
              <details className="-mb-2 text-sm">
                <summary className="flex min-h-11 w-fit cursor-pointer items-center text-accent-ink dense:min-h-9">Month by Month</summary>
                <table className="mb-2 w-full max-w-sm">
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th scope="col" className="py-1 font-medium">Month</th>
                      <th scope="col" className="py-1 text-right font-medium">Scores and listens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {months.map(({ month, count }) => (
                      <tr key={month} className="border-t-[0.5px] border-line">
                        <td className="py-1.5 text-ink">{recapLabel(month)}</td>
                        <td className="py-1.5 text-right text-ink tabular-nums">{count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
              </> : null}
            </div>
          </section>

          <section>
            <h2 className="mb-3 section-title">Biggest Disagreement</h2>
            {data.friendsUnavailable ? (
              <p role="status" className="notice">Friend comparisons couldn’t load. The rest of your recap is still here.</p>
            ) : split ? (
              <div className="list-group">
                <Link href={`/album/${split.album.album_id}/compare/${split.person.id}`} className="list-row">
                  <CoverImage url={split.album.album.cover_image_url} alt="" className="size-14 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate album-name">{split.album.album.title}</span>
                    <span className="block text-sm text-muted">
                      You {albumScore(split.mine)}, {split.person.name} {albumScore(split.theirs)}. {scoreGap(split.mine, split.theirs)} apart.
                    </span>
                  </span>
                  <IconChevronRight size={16} className="shrink-0 text-muted" />
                </Link>
              </div>
            ) : (
              <p className="card text-sm text-muted">No friend has scored the same albums yet.</p>
            )}
          </section>

          <p className="px-4 text-xs text-muted">
            Albums count in the year of their latest saved score, in UTC. Activity uses when each track score was last saved and the dates of logged listens. Friend comparisons use current scores.
          </p>
        </div>
      </div>
    </div>
  );
}

function Header({ heading, years, active }: { heading: string; years: number[]; active: string }) {
  const options = [...years.map((y) => ({ label: String(y), href: `/recap/year?year=${y}` })), { label: "All time", href: "/recap/year?year=all" }];
  return (
    <div className="space-y-4">
      <PageHeader title={heading} back={{ href: "/recap", label: "Monthly Recap" }} />
      {years.length ? (
        <nav aria-label="Recap period" className="pill-row">
          {options.map((o) => (
            <Link key={o.label} href={o.href} aria-current={o.label === active ? "page" : undefined} className="pill">
              {o.label === "All time" ? "All Time" : o.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 stat">{value}</dd>
    </div>
  );
}
