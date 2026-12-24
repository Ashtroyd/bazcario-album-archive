import type { Metadata } from "next";
import Link from "next/link";
import { CoverImage } from "@/components/CoverImage";
import { StatBars } from "@/components/StatBars";
import { PageHeader } from "@/components/ui/PageHeader";
import { artistHref } from "@/lib/artist-link";
import { requireUser } from "@/lib/auth";
import { archiveFinder, listeningTime, listeningYear, monthRows, yearChoices, type ListeningRow } from "@/lib/listening";
import { loadListening } from "@/lib/listening-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Listening" };

export default async function ListeningPage({ searchParams }: { searchParams: Promise<{ year?: string | string[] }> }) {
  const now = new Date();
  const year = listeningYear((await searchParams).year, now);
  await requireUser();
  const data = await loadListening(await createClient(), year).catch(() => {
    console.error(JSON.stringify({ event: "listening_load_failed" }));
    return null;
  });

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl space-y-6 lg:mx-0">
        <PageHeader phoneBack="/" title="Listening" />
        <section role="status" className="card">
          <p>Your listening couldn’t load.</p>
          <a href={`/listening?year=${year}`} className="btn btn-outline mt-3">Try Again</a>
        </section>
      </div>
    );
  }

  const { listening } = data;
  const find = archiveFinder(data.archive);
  const choices = yearChoices(listening.years, year, now);
  const months = monthRows(year, listening.months, now);

  return (
    <div className="mx-auto max-w-3xl space-y-6 lg:mx-0">
      <PageHeader phoneBack="/" title="Listening" subtitle="How long you’ve spent with your music. Only you can see this." />

      {choices.length > 1 ? (
        <nav aria-label="Year" className="segmented w-fit max-w-full">
          {choices.map((y) => (
            <Link key={y} href={`/listening?year=${y}`} aria-current={y === year ? "page" : undefined}>{y}</Link>
          ))}
        </nav>
      ) : null}

      {listening.plays === 0 ? (
        <section className="card">
          <h2 className="section-title">Nothing in {year} Yet</h2>
          <p className="mt-1 text-sm text-muted">Songs you play in Spotify are added up here.</p>
        </section>
      ) : (
        <>
          <section className="card">
            <h2 className="text-sm text-muted">Time listened in {year}</h2>
            <p className="mt-0.5 page-title">{listeningTime(listening.ms)}</p>
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:max-w-sm">
              <Stat label="Songs played" value={listening.plays.toLocaleString("en-GB")} />
              <Stat label="Days with music" value={listening.days.toLocaleString("en-GB")} />
            </dl>
          </section>

          <Ranking title="Most Played Albums" rows={listening.albums} empty="No albums yet." cover albumOf={(row) => find(row.name, row.artist ?? "")} />
          <Ranking title="Most Played Artists" rows={listening.artists} empty="No artists yet." />

          {months.length > 1 ? (
            <section className="card">
              <h2 className="mb-3 section-title">Month by Month</h2>
              <StatBars data={months.map((m) => ({ label: m.label, value: m.ms }))} format={listeningTime} labelWidth="w-10" valueWidth="w-24" />
            </section>
          ) : null}

          <p className="px-4 text-xs text-muted">
            Close estimates, worked out from the length of each song played. Years run in UTC.
            {listening.unknown > 0 ? ` ${listening.unknown.toLocaleString("en-GB")} ${listening.unknown === 1 ? "play has" : "plays have"} no known length and ${listening.unknown === 1 ? "adds" : "add"} no time.` : ""}
          </p>
        </>
      )}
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

function Ranking({ title, rows, empty, cover = false, albumOf }: {
  title: string;
  rows: ListeningRow[];
  empty: string;
  cover?: boolean;
  albumOf?: (row: ListeningRow) => { id: string; cover_image_url: string | null } | null;
}) {
  return (
    <section>
      <h2 className="mb-3 section-title">{title}</h2>
      {rows.length === 0 ? <p className="card text-sm text-muted">{empty}</p> : (
        <ol className={cover ? "list-group [--row-inset:7.25rem]" : "list-group [--row-inset:3.5rem]"}>
          {rows.map((row, i) => {
            const album = albumOf?.(row) ?? null;
            const href = cover ? (album ? `/album/${album.id}` : null) : artistHref(row.name);
            const inside = (
              <>
                <span className="w-7 shrink-0 text-center text-lg font-semibold tabular-nums">{i + 1}</span>
                {cover ? <CoverImage url={album?.cover_image_url ?? row.cover} alt="" className="size-12 shrink-0" /> : null}
                <span className="min-w-0 flex-1">
                  <span title={row.name} className="block truncate album-name text-base lg:text-sm">{row.name}</span>
                  {row.artist ? <span className="block truncate text-sm text-muted lg:text-xs">{row.artist}</span> : null}
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block font-semibold text-ink">{listeningTime(row.ms)}</span>
                  <span className="block text-xs text-muted">{row.plays.toLocaleString("en-GB")} {row.plays === 1 ? "play" : "plays"}</span>
                </span>
              </>
            );
            return (
              <li key={`${row.name}|${row.artist ?? ""}`}>
                {href ? <Link href={href} className="list-row">{inside}</Link> : <div className="list-row">{inside}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
