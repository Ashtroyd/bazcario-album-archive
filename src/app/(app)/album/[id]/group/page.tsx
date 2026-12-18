import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { ScoreBadge } from "@/components/ScoreBadge";
import {
  GROUP_MAX_FRIENDS,
  buildGroupRows,
  groupHighlights,
  parseGroupParam,
  toggleGroupMember,
} from "@/lib/groupCompare";
import { getAlbumHeading, titled } from "@/lib/page-metadata";
import { averageScore } from "@/lib/scoreTier";
import { createClient } from "@/lib/supabase/server";
import { cn, formatScore, scoreColor } from "@/lib/utils";
import type { Album, Track } from "@/lib/types";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const album = await getAlbumHeading(id);
  return titled(`${album ? album.title : "Album"} · group compare`);
}

type Rater = {
  user_id: string;
  overall_rating: number | string | null;
  profiles: { display_name: string | null; avatar_url: string | null } | null;
};

export default async function GroupComparePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ with?: string }>;
}) {
  const [{ id }, { with: withParam }] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const me = user!.id;

  const { data: albumData } = await supabase.from("albums").select("*").eq("id", id).maybeSingle();
  if (!albumData) notFound();
  const album = albumData as Album;

  const [{ data: tracksData }, { data: ratersData }, { data: myProfile }] = await Promise.all([
    supabase.from("tracks").select("*").eq("album_id", id).order("track_order"),
    supabase
      .from("ratings")
      .select("user_id, overall_rating, profiles(display_name, avatar_url)")
      .eq("album_id", id),
    supabase.from("profiles").select("display_name, avatar_url").eq("id", me).maybeSingle(),
  ]);
  const tracks = (tracksData ?? []) as Track[];
  const raters = (ratersData ?? []) as unknown as Rater[];
  const mine = raters.find((r) => r.user_id === me) ?? null;
  const candidates = raters
    .filter((r) => r.user_id !== me)
    .sort((a, b) => (a.profiles?.display_name ?? "").localeCompare(b.profiles?.display_name ?? ""));
  const candidateIds = candidates.map((c) => c.user_id);
  const selected = parseGroupParam(withParam, candidateIds) ?? candidateIds.slice(0, GROUP_MAX_FRIENDS);
  const people = [me, ...selected];

  const trackIds = tracks.map((t) => t.id);
  const { data: trData } =
    trackIds.length > 0
      ? await supabase
          .from("track_ratings")
          .select("user_id, track_id, rating")
          .in("user_id", people)
          .in("track_id", trackIds)
      : { data: [] };
  const scores = new Map<string, Map<string, number>>();
  for (const r of trData ?? []) {
    const m = scores.get(r.user_id) ?? new Map<string, number>();
    m.set(r.track_id, Number(r.rating));
    scores.set(r.user_id, m);
  }

  const rows = buildGroupRows(
    tracks.map((t) => ({ id: t.id, name: t.name, order: t.track_order })),
    people,
    scores,
  );
  const { divisive, consensus } = groupHighlights(rows);
  const byId = new Map(raters.map((r) => [r.user_id, r]));
  const overall = people.map((p) => {
    const v = byId.get(p)?.overall_rating;
    return v != null ? Number(v) : null;
  });
  const groupAverage = averageScore(overall);
  const columns = people.map((p) =>
    p === me
      ? { id: p, name: "You", avatar: (myProfile?.avatar_url as string | null) ?? null }
      : { id: p, name: byId.get(p)?.profiles?.display_name ?? "Friend", avatar: byId.get(p)?.profiles?.avatar_url ?? null },
  );
  const hrefWith = (ids: string[]) => `/album/${id}/group?with=${ids.join(",")}`;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="flex items-center gap-4">
        <CoverImage url={album.cover_image_url} alt="" className="h-16 w-16 shrink-0 rounded-lg" />
        <div className="min-w-0">
          <Link href={`/album/${id}`} className="text-xs text-muted hover:underline">
            ← {album.title}
          </Link>
          <h1 className="font-serif text-2xl font-bold text-ink">Group compare</h1>
          <p className="truncate text-sm text-muted">
            {album.artist} · you and up to {GROUP_MAX_FRIENDS} friends who rated it
          </p>
        </div>
      </header>

      {candidates.length === 0 ? (
        <div className="card text-sm text-muted">
          No friends have rated this album yet.{" "}
          <Link href={`/album/${id}`} className="text-accent hover:underline">
            Back to the album →
          </Link>
        </div>
      ) : (
        <>
          <section aria-label="Who's in the group" className="space-y-2">
            <p className="label">In the group</p>
            <div className="flex flex-wrap gap-2">
              {candidates.map((c) => {
                const on = selected.includes(c.user_id);
                const full = !on && selected.length >= GROUP_MAX_FRIENDS;
                const next = toggleGroupMember(selected, c.user_id);
                return full ? (
                  <span
                    key={c.user_id}
                    className="flex min-h-11 items-center gap-2 rounded-full border border-line px-3 py-1 text-sm text-muted opacity-60"
                    title={`Groups hold up to ${GROUP_MAX_FRIENDS} friends`}
                  >
                    <Avatar url={c.profiles?.avatar_url} name={c.profiles?.display_name} size={22} />
                    {c.profiles?.display_name ?? "Friend"}
                  </span>
                ) : (
                  <Link
                    key={c.user_id}
                    href={hrefWith(next)}
                    scroll={false}
                    aria-pressed={on}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors",
                      on ? "border-accent/50 bg-accent-soft text-ink" : "border-line bg-surface text-muted hover:bg-ivory",
                    )}
                  >
                    <Avatar url={c.profiles?.avatar_url} name={c.profiles?.display_name} size={22} />
                    {c.profiles?.display_name ?? "Friend"}
                    <span aria-hidden className="text-xs">{on ? "✓" : "+"}</span>
                  </Link>
                );
              })}
            </div>
          </section>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="surface-panel p-4">
              <p className="eyebrow">Group average</p>
              <ScoreBadge tier score={groupAverage} className="text-2xl" />
              <p className="text-xs text-muted">
                {overall.filter((n) => n != null).length} of {people.length} album scores
              </p>
            </div>
            <div className="surface-panel p-4">
              <p className="eyebrow">Most divisive</p>
              {divisive ? (
                <>
                  <p className="truncate font-medium text-ink">{divisive.name}</p>
                  <p className="text-xs text-muted">
                    {formatScore(Math.min(...divisive.scores.filter((n): n is number => n != null)))} to{" "}
                    {formatScore(Math.max(...divisive.scores.filter((n): n is number => n != null)))} · {formatScore(divisive.spread)} apart
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">Not enough shared track scores yet.</p>
              )}
            </div>
            <div className="surface-panel p-4">
              <p className="eyebrow">Everyone agrees</p>
              {consensus ? (
                <>
                  <p className="truncate font-medium text-ink">{consensus.name}</p>
                  <p className="text-xs text-muted">
                    Average {formatScore(consensus.average)} · within {formatScore(consensus.spread)}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">Not enough shared track scores yet.</p>
              )}
            </div>
          </div>

          <div className="surface-panel overflow-x-auto">
            <table className="w-full min-w-max border-collapse text-sm">
              <caption className="sr-only">Track scores for {album.title}, by person</caption>
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-xs font-medium text-muted">
                    Track
                  </th>
                  {columns.map((c) => (
                    <th key={c.id} scope="col" className="px-2 py-2 text-center font-medium">
                      <div className="flex flex-col items-center gap-1">
                        <Avatar url={c.avatar} name={c.name} size={26} />
                        <span className="max-w-16 truncate text-[11px] text-body" title={c.name}>
                          {c.name}
                        </span>
                      </div>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-center text-xs font-medium text-muted">
                    Avg
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.id}
                    className={cn(
                      "border-b border-line last:border-0",
                      r.id === divisive?.id && "bg-accent-soft/60",
                    )}
                  >
                    <th scope="row" className="sticky left-0 z-10 max-w-44 bg-surface px-3 py-2 text-left font-normal sm:max-w-72">
                      <span className="mr-1.5 text-xs text-muted tabular-nums">{r.order}</span>
                      <span className="text-ink">{r.name}</span>
                    </th>
                    {r.scores.map((s, i) => (
                      <td key={columns[i].id} className={cn("px-2 py-2 text-center tabular-nums", scoreColor(s))}>
                        {s != null ? formatScore(s) : <span className="text-muted">–</span>}
                      </td>
                    ))}
                    <td className={cn("px-3 py-2 text-center font-semibold tabular-nums", scoreColor(r.average))}>
                      {r.average != null ? formatScore(r.average) : <span className="text-muted">–</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line">
                  <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-xs font-semibold text-muted uppercase">
                    Album score
                  </th>
                  {overall.map((s, i) => (
                    <td key={columns[i].id} className={cn("px-2 py-2 text-center font-semibold tabular-nums", scoreColor(s))}>
                      {s != null ? formatScore(s) : <span className="text-muted">–</span>}
                    </td>
                  ))}
                  <td className={cn("px-3 py-2 text-center font-bold tabular-nums", scoreColor(groupAverage))}>
                    {groupAverage != null ? formatScore(groupAverage) : "–"}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {mine == null ? (
            <p className="text-sm text-muted">
              You haven&apos;t rated this album yet.{" "}
              <Link href={`/album/${id}`} className="text-accent hover:underline">
                Rate it →
              </Link>
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
