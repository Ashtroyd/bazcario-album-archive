import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CoverImage } from "@/components/CoverImage";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { ScoreStack } from "@/components/ScoreBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { groupByMonth } from "@/lib/diary";
import { scoreTier } from "@/lib/scoreTier";

export const metadata: Metadata = { title: "Diary" };

type DiaryRow = {
  id: string;
  album_id: string;
  listened_on: string;
  relisten: boolean;
  note: string | null;
  score: number | string | null;
  created_at: string;
  album: { id: string; title: string; artist: string; cover_image_url: string | null } | null;
};

const LIMIT = 300;

export default async function DiaryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data, error } = await supabase
    .from("listens")
    .select("id, album_id, listened_on, relisten, note, score, created_at, album:albums(id, title, artist, cover_image_url)")
    .eq("user_id", user.id)
    .order("listened_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  const listens = (data ?? []) as unknown as DiaryRow[];
  const months = groupByMonth(listens);

  const year = String(new Date().getFullYear());
  const thisYear = listens.filter((l) => l.listened_on.startsWith(year));
  const albumsThisYear = new Set(thisYear.map((l) => l.album_id)).size;
  const relistens = thisYear.filter((l) => l.relisten).length;

  return (
    <div className="mx-auto max-w-3xl lg:mx-0 space-y-4 lg:space-y-5">
      <PageHeader title="Diary" subtitle="Every album you log, by date. Log a listen from any album page." />
      <LibraryModeSwitch active="diary" />

      {listens.length > 0 ? (
        <dl className="surface-panel grid grid-cols-3 py-4 text-center">
          {[
            { label: `Listens in ${year}`, value: thisYear.length },
            { label: "Albums", value: albumsThisYear },
            { label: "Relistens", value: relistens },
          ].map((tile) => (
            <div key={tile.label} className="flex flex-col-reverse px-2 not-first:border-l-[0.5px] not-first:border-line">
              <dt className="text-xs text-muted">{tile.label}</dt>
              <dd className="stat">{tile.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {error ? (
        <p role="status" className="notice" data-tone="bad">
          Your diary couldn’t load. Reload to try again.
        </p>
      ) : months.length === 0 ? (
        <section className="surface-panel px-6 py-9 text-center">
          <h2 className="section-title">Nothing Logged Yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Open an album and use <span className="font-medium">Log a Listen</span>. Your score is saved with each
            listen, so you can see how it changes over time.
          </p>
          <Link href="/albums" className="btn btn-outline mt-4">Browse Your Library</Link>
        </section>
      ) : (
        <div className="space-y-7 pt-1.5">
          {months.map((month) => (
            <section key={month.key} aria-labelledby={`month-${month.key}`} className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3 px-1">
                <h2 id={`month-${month.key}`} className="section-title">{month.label}</h2>
                <p className="text-sm text-muted">{month.items.length} {month.items.length === 1 ? "listen" : "listens"}</p>
              </div>
              <ul className="list-group [--row-inset:7.25rem]">
                {month.items.map((listen) => (
                  <li key={listen.id} className="list-row transition-colors has-[a]:hover:bg-ivory">
                    <time dateTime={listen.listened_on} className="w-7 shrink-0 text-center text-xl font-semibold text-ink tabular-nums">
                      {Number(listen.listened_on.slice(8, 10))}
                    </time>
                    <CoverImage url={listen.album?.cover_image_url ?? null} alt="" className="size-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      {listen.album ? (
                        <Link href={`/album/${listen.album.id}`} title={listen.album.title} className="album-name block truncate text-base after:absolute after:inset-0 lg:text-sm">
                          {listen.album.title}
                        </Link>
                      ) : (
                        <span className="block text-sm text-muted">Album removed</span>
                      )}
                      <p className="truncate text-sm text-muted lg:text-xs">
                        {[listen.album?.artist, listen.relisten ? "Relisten" : null].filter(Boolean).join(", ")}
                      </p>
                      {listen.note ? <p className="mt-0.5 line-clamp-2 text-sm text-body lg:text-xs">{listen.note}</p> : null}
                    </div>
                    {listen.score != null ? <ScoreStack score={Number(listen.score)} note={scoreTier(Number(listen.score))} /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {listens.length === LIMIT ? (
            <p className="px-4 text-xs text-muted">Showing your latest {LIMIT} listens.</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
