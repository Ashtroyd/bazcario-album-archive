import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { loadMonthlyRecap } from "@/lib/monthly-recap-data";
import { currentRecapMonth, recapLabel, validRecapMonth } from "@/lib/recap-month";
import { AlbumScore, albumScore, scoreGap } from "@/components/AlbumScore";
import { COVER_SIZES } from "@/components/CoverImage";
import { IconChevronRight } from "@/components/icons";
import { RecapShareCard } from "@/components/RecapShareCard";
import { PageHeader } from "@/components/ui/PageHeader";
import { UnfinishedNote } from "@/components/UnfinishedNote";
import { cn } from "@/lib/utils";
import { AlbumTile } from "./AlbumTile";
import { cardCover } from "./card-cover";

export const metadata: Metadata = { title: "Monthly Recap" };

export default async function MonthlyRecapPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const month = validRecapMonth((await searchParams).month);
  const user = await requireUser();
  const client = await createClient();
  let data: Awaited<ReturnType<typeof loadMonthlyRecap>> | null = null;
  try {
    data = await loadMonthlyRecap(client, user.id, month);
  } catch {
    console.error(JSON.stringify({ event: "monthly_recap_load_failed" }));
  }
  const recap = data?.recap;
  const songs = recap?.picks.length ? recap.picks : recap?.tracks ?? [];
  const [monthName, year] = recapLabel(month).split(" ");
  const count = recap?.albums.length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title={recapLabel(month)}
        subtitle={month === currentRecapMonth() ? "Your month in music so far" : "Your month in music"}
        back={{ href: "/profile", label: "Profile" }}
        actions={<Link href="/recap/year" className="btn btn-outline whitespace-nowrap">Year in Music</Link>}
      />
      <form className="flex max-w-sm flex-wrap items-center gap-2">
        <label className="form-row min-w-0 flex-[1_1_14rem] rounded-card bg-surface">
          <span className="form-label">Month</span>
          <input id="recap-month" type="month" name="month" min="2000-01" max={currentRecapMonth()} defaultValue={month} className="form-date" />
        </label>
        <button type="submit" className="btn btn-outline">Show</button>
      </form>

      {!recap ? (
        <section role="status" className="card">
          <p>Your recap couldn’t load.</p>
          <a href={`/recap?month=${month}`} className="btn btn-outline mt-3">Try Again</a>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
          <div className="min-w-0 space-y-8">
            <section className="card">
              <h2 className="section-title">{count ? `${count} ${count === 1 ? "Album" : "Albums"} on Record` : "A Quieter Month"}</h2>
              <p className="mt-1 text-sm text-muted">{recap.average !== null ? `Rated or revisited, ${albumScore(recap.average)} on average.` : "No finished albums this month."}</p>
              <UnfinishedNote count={data?.unfinished ?? 0} className="mt-2" />
            </section>
            <section>
              <h2 className="mb-3 section-title">Highest Scores This Month</h2>
              {count ? (
                <ol className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3">
                  {recap.albums.slice(0, 3).map((row, i) => (
                    <li key={row.album_id} className={cn("min-w-0", i === 0 && "max-sm:col-span-2")}>
                      <AlbumTile
                        id={row.album_id}
                        title={row.album!.title}
                        artist={row.album!.artist}
                        cover={row.album!.cover_image_url}
                        score={Number(row.overall_rating)}
                        sizes={i === 0 ? "(max-width: 639px) 92vw, 280px" : COVER_SIZES.grid}
                      />
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="card text-sm text-muted">Score every track on an album to see it here, or choose another month.</p>
              )}
            </section>
          </div>

          <div className="mx-auto w-full max-w-md lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <RecapShareCard
              name={recapLabel(month)}
              card={{
                title: monthName,
                kicker: `${year} Monthly Recap`,
                summary: recap.average !== null ? `${count} ${count === 1 ? "album" : "albums"}, ${albumScore(recap.average)} average` : "A quieter month",
                note: songs.length ? `Favourite song: ${songs[0].title}, ${songs[0].artist}` : "",
                albums: recap.albums.slice(0, 5).map((row) => ({ title: row.album!.title, artist: row.album!.artist, score: albumScore(row.overall_rating), cover: cardCover(row.album!.cover_image_url), bars: null })),
              }}
            />
          </div>

          <div className="min-w-0 space-y-8">
            <section>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="section-title">{recap.picks.length ? "Your Favourite Songs" : "Favourite Tracks"}</h2>
                <Link href={`/favourites/${month}`} className="see-all">Edit</Link>
              </div>
              {songs.length ? (
                <ol className="list-group [--row-inset:3rem]">
                  {songs.map((song, index) => (
                    <li key={song.id} className="list-row">
                      <span className="w-5 shrink-0 text-center text-sm text-muted tabular-nums">{index + 1}</span>
                      <span className="min-w-0">
                        <span className="block text-base font-medium dense:text-sm">{song.title}</span>
                        <span className="block text-xs text-muted">{song.artist}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="card text-sm text-muted">Pick your favourite tracks on an album, or save this month’s favourite songs.</p>
              )}
            </section>
            <section>
              <h2 className="mb-3 section-title">Agree to Disagree</h2>
              {data?.insightsUnavailable ? (
                <p role="status" className="notice">Friend comparisons couldn’t load. Your own recap is still available.</p>
              ) : recap.disagreements.length ? (
                <div className="list-group">
                  {recap.disagreements.map((row) => (
                    <Link key={row.album.id + row.person.id} href={`/album/${row.album.id}/compare/${row.person.id}`} className="list-row">
                      <span className="min-w-0 flex-1">
                        <span className="block album-name">{row.album.title}</span>
                        <span className="block text-sm text-muted">You {albumScore(row.mine)}, {row.person.name} {albumScore(row.theirs)}. {scoreGap(row.mine, row.theirs)} apart.</span>
                      </span>
                      <IconChevronRight size={16} className="shrink-0 text-muted" />
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="card text-sm text-muted">No friend’s score is 2 or more away from yours on this month’s albums.</p>
              )}
              <p className="mt-2 px-4 text-xs text-muted">Compared with your friends’ current shared scores, not the ones they had at the time.</p>
            </section>
            {count > 3 && (
              <section>
                <h2 className="mb-3 section-title">All Albums This Month</h2>
                <ul className="list-group">
                  {recap.albums.map((row) => (
                    <li key={row.album_id}>
                      <Link href={`/album/${row.album_id}`} className="list-row justify-between">
                        <span className="min-w-0">
                          <span className="block truncate album-name">{row.album!.title}</span>
                          <span className="block truncate text-xs text-muted">{row.album!.artist}</span>
                        </span>
                        <AlbumScore score={row.overall_rating} className="text-lg" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="px-4 text-xs text-muted">
              Based on the latest saved rating update, grouped in UTC. Editing a score or album notes can move an album between months. Favourite tracks and friend comparisons use current data; these recaps aren’t frozen history.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
