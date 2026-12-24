import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/Avatar";
import { Sleeve } from "@/components/album/Sleeve";
import { CompareHeading } from "@/components/compare/CompareParts";
import { GroupTable } from "@/components/compare/GroupTable";
import { IconPlus, IconX } from "@/components/icons";
import { ScoreBadge } from "@/components/ScoreBadge";
import {
  GROUP_MAX_FRIENDS,
  buildGroupRows,
  groupHighlights,
  parseGroupParam,
  toggleGroupMember,
} from "@/lib/groupCompare";
import { getAlbumHeading, titled } from "@/lib/page-metadata";
import { hiddenText } from "@/lib/rate-together";
import { loadPairings } from "@/lib/rate-together-data";
import { averageScore } from "@/lib/scoreTier";
import { createClient } from "@/lib/supabase/server";
import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";
import type { Album, CoverColors, Track } from "@/lib/types";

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

  const [{ data: tracksData }, { data: ratersData }, { data: myProfile }, pairings] = await Promise.all([
    supabase.from("tracks").select("*").eq("album_id", id).order("track_order"),
    supabase
      .from("ratings")
      .select("user_id, overall_rating, profiles(display_name, avatar_url)")
      .eq("album_id", id),
    supabase.from("profiles").select("display_name, avatar_url").eq("id", me).maybeSingle(),
    loadPairings(supabase, id),
  ]);
  const tracks = (tracksData ?? []) as Track[];
  const raters = (ratersData ?? []) as unknown as Rater[];
  const mine = raters.find((r) => r.user_id === me) ?? null;
  const candidates = raters
    .filter((r) => r.user_id !== me)
    .sort((a, b) => (a.profiles?.display_name ?? "").localeCompare(b.profiles?.display_name ?? ""));
  // Not among the candidates: the database leaves them out until their scores can be seen, or while they're Private.
  const hiddenFriends = pairings.filter((p) => hiddenText(p));
  const hiddenLines = hiddenFriends.map((p) => <p key={p.id} className="text-sm wrap-anywhere text-muted">{p.friend.name}: {hiddenText(p)}</p>);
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
    <Sleeve colors={album.cover_colors as CoverColors | null} back={`/album/${id}`} title="Group Compare" className="space-y-7">
      <CompareHeading cover={album.cover_image_url} title="Group Compare" album={album.title} detail={album.artist} />

      {candidates.length === 0 ? (
        <div className="card text-center text-sm text-muted">{hiddenFriends.length > 0 ? hiddenLines : <p>No friends have rated this album yet.</p>}</div>
      ) : (
        <>
          <section aria-label="Who's in the group" className="space-y-2.5 text-center">
            <p className="text-sm text-muted">You and up to {GROUP_MAX_FRIENDS} friends who rated it</p>
            <div className="flex flex-wrap justify-center gap-2">
              {candidates.map((c) => {
                const on = selected.includes(c.user_id);
                const full = !on && selected.length >= GROUP_MAX_FRIENDS;
                const next = toggleGroupMember(selected, c.user_id);
                return full ? (
                  <span
                    key={c.user_id}
                    className="flex min-h-11 items-center gap-2 rounded-full bg-ivory pr-4 pl-1.5 text-sm text-muted opacity-60 dense:min-h-9"
                    title={`Groups hold up to ${GROUP_MAX_FRIENDS} friends`}
                  >
                    <Avatar url={c.profiles?.avatar_url} name={c.profiles?.display_name} size={28} />
                    {c.profiles?.display_name ?? "Friend"}
                  </span>
                ) : (
                  <Link
                    key={c.user_id}
                    href={hrefWith(next)}
                    scroll={false}
                    aria-label={`${on ? "Remove" : "Add"} ${c.profiles?.display_name ?? "Friend"}`}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-full bg-ivory pr-4 pl-1.5 text-sm font-medium transition-colors hover:bg-line dense:min-h-9",
                      on ? "text-ink" : "text-muted",
                    )}
                  >
                    <Avatar url={c.profiles?.avatar_url} name={c.profiles?.display_name} size={28} />
                    {c.profiles?.display_name ?? "Friend"}
                    {on ? <IconX size={14} /> : <IconPlus size={14} />}
                  </Link>
                );
              })}
            </div>
            {hiddenLines}
          </section>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="card">
              <p className="eyebrow">Group Average</p>
              <ScoreBadge tier score={groupAverage} className="text-3xl" />
              <p className="text-sm text-muted">
                {overall.filter((n) => n != null).length} of {people.length} album scores
              </p>
            </div>
            <div className="card">
              <p className="eyebrow">Most Divisive</p>
              {divisive ? (
                <>
                  <p className="mt-0.5 truncate text-base font-semibold text-ink">{divisive.name}</p>
                  <p className="text-sm text-muted">
                    {trackScore(Math.min(...divisive.scores.filter((n): n is number => n != null)))} to{" "}
                    {trackScore(Math.max(...divisive.scores.filter((n): n is number => n != null)))}, {trackScore(divisive.spread ?? 0)} apart
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">Not enough shared track scores yet.</p>
              )}
            </div>
            <div className="card">
              <p className="eyebrow">Everyone Agrees</p>
              {consensus ? (
                <>
                  <p className="mt-0.5 truncate text-base font-semibold text-ink">{consensus.name}</p>
                  <p className="text-sm text-muted">
                    Average {trackScore(consensus.average ?? 0)}, within {trackScore(consensus.spread ?? 0)}
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted">Not enough shared track scores yet.</p>
              )}
            </div>
          </div>

          <GroupTable caption={`Track scores for ${album.title}, by person`} columns={columns} rows={rows} overall={overall} groupAverage={groupAverage} highlightId={divisive?.id ?? null} />
          {mine == null ? (
            <p className="text-sm text-muted">
              You haven&apos;t rated this album yet.{" "}
              <Link href={`/album/${id}`} className="font-semibold text-accent-ink hover:underline">
                Rate it
              </Link>
            </p>
          ) : null}
        </>
      )}
    </Sleeve>
  );
}
