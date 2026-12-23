import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { listeningStage, QUEUE_LABELS, type QueueStatus, type ListeningStage } from "@/lib/listening-queue";
import { loadHubRatings } from "@/lib/friends-hub-data";
import { loadListeningQueue } from "@/lib/listening-queue-data";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { IconChevronRight, IconSearch } from "@/components/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { ScoreStack } from "@/components/ScoreBadge";
import { scoreTier } from "@/lib/scoreTier";
import { ListeningQueueControl } from "@/components/ListeningQueueControl";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import type { HubAlbum } from "@/lib/friends-hub";

export const metadata: Metadata = { title: "Listening queue" };

export default async function ListeningQueuePage({ searchParams }: { searchParams: Promise<{ stage?: string; q?: string }> }) {
  const sp = await searchParams;
  const stage: ListeningStage = sp.stage === "listening" || sp.stage === "rated" ? sp.stage : "want";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const queued: Awaited<ReturnType<typeof loadListeningQueue>> = [];
  let ratings: Awaited<ReturnType<typeof loadHubRatings>> = [];
  let failed = false;
  try {
    const [entries, scores] = await Promise.all([loadListeningQueue(supabase, user.id), loadHubRatings(supabase, [user.id])]);
    queued.push(...entries); ratings = scores;
  } catch { failed = true; }
  const scoreMap = new Map(ratings.map((row) => [row.album_id, Number(row.overall_rating)]));
  const groups: Record<ListeningStage, { album: HubAlbum; status: QueueStatus | null; score: number | null }[]> = { want: [], listening: [], rated: [] };
  for (const row of queued) {
    if (!row.album || listeningStage(row.status, scoreMap.get(row.album_id)) === "rated") continue;
    groups[row.status].push({ album: row.album, status: row.status, score: null });
  }
  for (const row of ratings) if (row.album && listeningStage(null, row.overall_rating) === "rated") groups.rated.push({ album: row.album, status: null, score: Number(row.overall_rating) });
  const q = (sp.q ?? "").trim().toLowerCase();
  const list = groups[stage].filter(({ album }) => !q || `${album.title} ${album.artist}`.toLowerCase().includes(q));
  const empty = q ? { title: "No Matching Albums", text: "Try another album or artist name." }
    : stage === "want" ? { title: "Your Next Favourite Starts Here", text: "Use Save for later on your friends’ picks, or Want to listen on any album." }
    : stage === "listening" ? { title: "Nothing Playing Yet", text: "Move an album from Want to listen into Listening when you start it." }
    : { title: "Your Rated Albums Will Appear Here", text: "An album moves here automatically as you score its tracks." };

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader title="Queue" subtitle="Save a record for later. Press play when you’re ready." />
      <LibraryModeSwitch active="queue" />

      <div className="flex flex-wrap items-center gap-3">
        <nav aria-label="Listening stage" className="segmented w-full [&>*]:flex-auto max-sm:[&>*]:px-2 sm:max-w-md lg:w-auto">
          {(["want", "listening", "rated"] as const).map((key) => (
            <Link
              key={key}
              href={`/queue?${new URLSearchParams({ stage: key, ...(sp.q ? { q: sp.q } : {}) })}`}
              aria-current={stage === key ? "page" : undefined}
              className="gap-1.5"
            >
              {QUEUE_LABELS[key]} <span className="font-normal tabular-nums opacity-80 max-[359px]:hidden">{groups[key].length}</span>
            </Link>
          ))}
        </nav>
        <form role="search" className="relative w-full sm:max-w-md lg:ml-auto lg:w-64">
          <input type="hidden" name="stage" value={stage} />
          <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
          <input
            type="search"
            name="q"
            defaultValue={sp.q ?? ""}
            aria-label="Search your listening queue"
            placeholder="Album or artist"
            enterKeyHint="search"
            className="input pr-20 pl-10 dense:h-9 dense:min-h-9 dense:py-0"
          />
          <button type="submit" className="btn btn-ghost absolute top-0 right-0">Search</button>
        </form>
      </div>

      {failed ? (
        <p role="status" className="notice" data-tone="bad">Your queue couldn’t load. Reload to try again.</p>
      ) : list.length === 0 ? (
        <section className="surface-panel px-6 py-9 text-center">
          <h2 className="section-title text-balance">{empty.title}</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">{empty.text}</p>
          <Link href={stage === "listening" ? "/queue" : "/albums?scope=all"} className="btn btn-outline mt-4">
            {stage === "listening" ? "See Saved Albums" : "Browse Albums"}
          </Link>
        </section>
      ) : stage === "rated" ? (
        <ul className="list-group [--row-inset:4.75rem]">
          {list.map(({ album, score }) => (
            <li key={album.id}>
              <Link href={`/album/${album.id}`} className="list-row">
                <CoverImage url={album.cover_image_url} alt="" className="size-12 shrink-0" />
                <Names album={album} />
                <ScoreStack score={score} note={scoreTier(score)} />
                <IconChevronRight size={17} className="shrink-0 text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
          {list.map(({ album, status }) => (
            <li key={album.id} className="surface-panel flex flex-col justify-between gap-3 p-4">
              <Link href={`/album/${album.id}`} className="group flex items-center gap-4 rounded-cover">
                <CoverImage sizes={COVER_SIZES.wall} url={album.cover_image_url} alt="" className="size-24 shrink-0 transition-opacity group-hover:opacity-90" />
                <Names album={album} roomy />
              </Link>
              <ListeningQueueControl albumId={album.id} initialStatus={status} />
            </li>
          ))}
        </ul>
      )}

      <p className="px-4 text-xs text-muted">Your queue is private. An album counts as rated once you’ve scored a track. Taking one out of the queue never deletes ratings or notes.</p>
    </div>
  );
}

function Names({ album, roomy = false }: { album: HubAlbum; roomy?: boolean }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={`album-name text-base ${roomy ? "line-clamp-2 break-words" : "block truncate lg:text-sm"}`} title={album.title}>{album.title}</span>
      <span className={`text-sm text-muted ${roomy ? "line-clamp-2" : "block truncate lg:text-xs"}`}>{album.artist}</span>
    </span>
  );
}
