import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CoverImage } from "@/components/CoverImage";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import { ScoreBadge } from "@/components/ScoreBadge";
import { groupByMonth } from "@/lib/diary";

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
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Your listening</p>
          <h1 className="font-serif text-3xl font-bold text-ink">Diary</h1>
          <p className="mt-1 text-sm text-muted">Every album you log, by date. Log a listen from any album page.</p>
        </div>
        <LibraryModeSwitch active="diary" />
      </header>

      {listens.length > 0 ? (
        <dl className="grid grid-cols-3 gap-3">
          {[
            { label: `Listens in ${year}`, value: thisYear.length },
            { label: "Albums", value: albumsThisYear },
            { label: "Relistens", value: relistens },
          ].map((tile) => (
            <div key={tile.label} className="surface-panel p-4">
              <dt className="text-xs text-muted">{tile.label}</dt>
              <dd className="mt-1 font-serif text-2xl font-bold text-ink tabular-nums">{tile.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {error ? (
        <p role="status" className="rounded-xl bg-accent-soft p-5 text-sm text-accent">
          Your diary couldn’t load. Reload to try again.
        </p>
      ) : months.length === 0 ? (
        <section className="surface-panel p-7 text-center">
          <h2 className="font-serif text-xl font-semibold text-ink">Nothing logged yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Open an album and use <span className="font-medium">Log listen</span> under your track ratings. Your score is saved with each
            listen, so you can see how it changes over time.
          </p>
          <Link href="/albums" className="btn btn-outline mt-4">Browse your library</Link>
        </section>
      ) : (
        <div className="space-y-6">
          {months.map((month) => (
            <section key={month.key} aria-labelledby={`month-${month.key}`} className="space-y-2">
              <h2 id={`month-${month.key}`} className="text-xs font-semibold tracking-wide text-muted uppercase">
                {month.label} · {month.items.length}
              </h2>
              <ul className="surface-panel divide-y divide-line">
                {month.items.map((listen) => (
                  <li key={listen.id} className="flex items-center gap-3 p-3">
                    <span className="w-8 shrink-0 text-center font-serif text-lg font-semibold text-ink tabular-nums">
                      {Number(listen.listened_on.slice(8, 10))}
                    </span>
                    <CoverImage url={listen.album?.cover_image_url ?? null} alt="" className="h-12 w-12 shrink-0 rounded-md" />
                    <div className="min-w-0 flex-1">
                      {listen.album ? (
                        <Link href={`/album/${listen.album.id}`} className="block truncate text-sm font-medium text-ink hover:text-accent">
                          {listen.album.title}
                        </Link>
                      ) : (
                        <span className="block text-sm text-muted">Album removed</span>
                      )}
                      <p className="truncate text-xs text-muted">
                        {listen.album?.artist}
                        {listen.relisten ? " · Relisten" : ""}
                      </p>
                      {listen.note ? <p className="mt-0.5 line-clamp-2 text-xs text-body">{listen.note}</p> : null}
                    </div>
                    {listen.score != null ? <ScoreBadge tier score={Number(listen.score)} className="shrink-0 text-sm" /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {listens.length === LIMIT ? (
            <p className="text-xs text-muted">Showing your latest {LIMIT} listens.</p>
          ) : null}
        </div>
      )}
    </div>
  );
}
