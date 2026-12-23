import type { Metadata } from "next";
import { getImageProps } from "next/image";
import Link from "next/link";
import { ActivityHeatmap } from "@/components/ActivityHeatmap";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { TrackBars } from "@/components/library/TrackBars";
import { RecapShareCard } from "@/components/RecapShareCard";
import { ScoreBadge } from "@/components/ScoreBadge";
import { requireUser } from "@/lib/auth";
import { normalizeTrustedCoverUrl } from "@/lib/coverUrl";
import { recapLabel } from "@/lib/recap-month";
import { createClient } from "@/lib/supabase/server";
import { cn, formatScore } from "@/lib/utils";
import { loadYearRecap } from "@/lib/year-recap-data";
import {
  biggestDisagreement,
  dailyCounts,
  heatmapWeeks,
  inScope,
  kindestHarshest,
  parseRecapScope,
  ratingAge,
  scoredAlbums,
  streaks,
  TOP_ALBUMS,
  topGenre,
} from "@/lib/yearRecap";
import { UnfinishedNote } from "@/components/UnfinishedNote";

export const metadata: Metadata = { title: "Year in music" };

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
  const heading = isAll ? "Your all-time archive" : `Your ${scope.year} in music`;
  const scopeLabel = isAll ? "All time" : String(scope.year);

  if (!data) {
    return (
      <div className="space-y-6">
        <Header heading={heading} years={[]} active={scopeLabel} />
        <section role="status" className="surface-panel p-6">
          <p>Your recap couldn’t load. Reload to try again.</p>
          <a href={`/recap/year?year=${isAll ? "all" : scope.year}`} className="btn btn-outline mt-3">Retry</a>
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
  const { activeDays, longest } = streaks(counts);
  const split = biggestDisagreement(albums, data.friendRows, data.people);
  const { bars } = data;
  const top = albums.slice(0, TOP_ALBUMS);
  const heatSummary = `${activeDays} active ${activeDays === 1 ? "day" : "days"} ${isAll ? "in the last 52 weeks" : `in ${scope.year}`}, longest streak ${longest} ${longest === 1 ? "day" : "days"}.`;

  const facts: { label: string; value: string; detail: string }[] = [];
  if (age != null) facts.push({ label: "Rating age", value: String(age), detail: "Average release year, weighted by your scores" });
  if (kindest) facts.push({ label: "Kindest month", value: recapLabel(kindest.month).split(" ")[0], detail: `${formatScore(kindest.average)} average over ${kindest.count} albums` });
  if (harshest) facts.push({ label: "Toughest month", value: recapLabel(harshest.month).split(" ")[0], detail: `${formatScore(harshest.average)} average over ${harshest.count} albums` });
  if (genre) facts.push({ label: "Most rated genre", value: genre.genre, detail: `${genre.count} ${genre.count === 1 ? "album" : "albums"}` });
  if (longest > 1) facts.push({ label: "Longest streak", value: `${longest} days`, detail: isAll ? "In the last 52 weeks" : "In a row with a score or listen" });

  return (
    <div className="space-y-7">
      <Header heading={heading} years={data.years} active={scopeLabel} />
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-7">
          <section className="surface-panel p-5 sm:p-6">
            <h2 className="section-title">
              {albums.length ? `${albums.length} ${albums.length === 1 ? "album" : "albums"} on record.` : isAll ? "Your archive starts here." : "A quiet year so far."}
            </h2>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Average score" value={average != null ? formatScore(average) : "–"} />
              <Stat label="Tracks scored" value={data.tracksRated.toLocaleString("en-GB")} />
              <Stat label="Listens logged" value={data.listenCount.toLocaleString("en-GB")} />
              <Stat label="Active days" value={activeDays.toLocaleString("en-GB")} />
            </dl>
            <UnfinishedNote count={data.unfinished.filter((r) => inScope(r.updated_at, scope)).length} className="mt-4" />
          </section>

          <section>
            <h2 className="mb-3 section-title">{isAll ? "Your highest scores ever" : "Top albums of the year"}</h2>
            {top.length ? (
              <ol className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-5">
                {top.map((a, i) => (
                  <li key={a.album_id} className={cn(i === 0 && "col-span-2 sm:col-span-1")}>
                    <Link href={`/album/${a.album_id}`} className="group block">
                      <CoverImage
                        sizes={i === 0 ? "(max-width: 639px) 92vw, 208px" : COVER_SIZES.tile}
                        url={a.album.cover_image_url}
                        alt=""
                        className="aspect-square w-full outline outline-1 -outline-offset-1 outline-ink/10"
                      />
                      <h3 className="mt-2 truncate album-name text-sm decoration-2 underline-offset-4 group-hover:underline" title={a.album.title}>{i + 1}. {a.album.title}</h3>
                      <p className="truncate text-xs text-muted">{a.album.artist}</p>
                      <ScoreBadge tier score={a.score} className="mt-0.5 text-sm" />
                    </Link>
                    {bars.has(a.album_id) ? <TrackBars album={bars.get(a.album_id)!} className="pt-2" /> : null}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">Score every track on an album to see it here.</p>
            )}
          </section>

          {facts.length > 0 ? (
            <section aria-label="Highlights" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {facts.map((f) => (
                <div key={f.label} className="surface-panel p-4">
                  <p className="eyebrow">{f.label}</p>
                  <p className="mt-0.5 truncate section-title">{f.value}</p>
                  <p className="text-xs text-muted">{f.detail}</p>
                </div>
              ))}
            </section>
          ) : null}

          <section className="surface-panel space-y-3 p-5">
            <div>
              <h2 className="section-title">When you listened</h2>
              <p className="text-sm text-muted">{heatSummary} Each square is a day of track scores and logged listens.</p>
            </div>
            <ActivityHeatmap weeks={weeks} summary={heatSummary} />
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-accent">Month by month</summary>
              <MonthTable counts={counts} start={data.range.start} end={data.range.end} />
            </details>
          </section>

          <section>
            <h2 className="mb-3 section-title">Biggest disagreement</h2>
            {data.friendsUnavailable ? (
              <p role="status" className="text-sm text-accent">Friend comparisons couldn’t load. The rest of your recap is still here.</p>
            ) : split ? (
              <Link href={`/album/${split.album.album_id}/compare/${split.person.id}`} className="surface-panel flex items-center gap-4 p-4">
                <CoverImage url={split.album.album.cover_image_url} alt="" className="h-14 w-14 shrink-0" />
                <div className="min-w-0">
                  <p className="truncate album-name text-sm">{split.album.album.title}</p>
                  <p className="text-sm text-muted">
                    You: {formatScore(split.mine)} · {split.person.name}: {formatScore(split.theirs)} · {formatScore(split.gap)} apart
                  </p>
                </div>
              </Link>
            ) : (
              <p className="text-sm text-muted">No friend has scored the same albums yet.</p>
            )}
          </section>

          <p className="text-xs leading-relaxed text-muted">
            Albums count in the year of their latest saved score, in UTC. Activity uses when each track score was last saved and the dates of logged listens. Friend comparisons use current scores.
          </p>
        </div>
        <RecapShareCard
          variant="album"
          covers={top.length ? {
            title: scopeLabel,
            kicker: isAll ? "ALL-TIME RECAP" : "YEAR IN MUSIC",
            summary: `${albums.length} ${albums.length === 1 ? "album" : "albums"} on record · ${formatScore(average)}/10 average`,
            note: [kindest ? `Kindest month: ${recapLabel(kindest.month).split(" ")[0]}` : null, genre ? `Most rated: ${genre.genre}` : null].filter(Boolean).join(" · "),
            albums: top.map((a) => ({ title: a.album.title, artist: a.album.artist, score: formatScore(a.score), cover: cardCover(a.album.cover_image_url), bars: bars.get(a.album_id) ?? null })),
          } : undefined}
          data={{
            month: scopeLabel,
            title: isAll ? "All time" : String(scope.kind === "year" ? scope.year : ""),
            kicker: isAll ? "ALL-TIME RECAP" : "YEAR IN MUSIC",
            footer: "Latest saved scores · Album Archive",
            count: albums.length,
            countLabel: albums.length === 1 ? "album on record" : "albums on record",
            detail: [average != null ? `${formatScore(average)}/10 average` : null, age != null ? `rating age ${age}` : null].filter(Boolean).join(" · ") || "No scored albums yet",
            highlights: top.map((a) => ({ title: a.album.title, detail: `${a.album.artist} · ${formatScore(a.score)}/10` })),
            extra: [kindest ? `Kindest month: ${recapLabel(kindest.month).split(" ")[0]}` : null, genre ? `Most rated: ${genre.genre}` : null].filter((x): x is string => x != null),
          }}
        />
      </div>
    </div>
  );
}

/** Served from our own address where possible: a browser won't save a picture drawn from someone else's. */
function cardCover(url: string | null): string | null {
  return url && normalizeTrustedCoverUrl(url) ? getImageProps({ src: url, alt: "", width: 640, height: 640 }).props.src : url;
}

function Header({ heading, years, active }: { heading: string; years: number[]; active: string }) {
  const options = [...years.map((y) => ({ label: String(y), href: `/recap/year?year=${y}` })), { label: "All time", href: "/recap/year?year=all" }];
  return (
    <header className="space-y-4">
      <Link href="/recap" className="text-sm text-accent">← Monthly recap</Link>
      <div>
        <p className="eyebrow">On record</p>
        <h1 data-long className="page-title">{heading}</h1>
      </div>
      {years.length ? (
        <nav aria-label="Recap period" className="flex flex-wrap gap-2">
          {options.map((o) => (
            <Link
              key={o.label}
              href={o.href}
              aria-current={o.label === active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center px-4 text-sm transition-colors",
                o.label === active ? "bg-ink text-paper" : "border border-line bg-surface text-muted hover:text-ink",
              )}
            >
              {o.label}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="stat mt-1">{value}</dd>
    </div>
  );
}

function MonthTable({ counts, start, end }: { counts: Map<string, number>; start: string; end: string }) {
  const months = new Map<string, number>();
  for (let t = Date.parse(start + "T00:00:00Z"); t <= Date.parse(end + "T00:00:00Z"); t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10);
    months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + (counts.get(d) ?? 0));
  }
  return (
    <table className="mt-2 w-full max-w-sm text-sm">
      <thead>
        <tr className="text-left text-xs text-muted">
          <th scope="col" className="py-1 font-medium">Month</th>
          <th scope="col" className="py-1 text-right font-medium">Scores and listens</th>
        </tr>
      </thead>
      <tbody>
        {[...months].map(([m, n]) => (
          <tr key={m} className="border-t border-line">
            <td className="py-1 text-body">{recapLabel(m)}</td>
            <td className="py-1 text-right tabular-nums text-body">{n}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
