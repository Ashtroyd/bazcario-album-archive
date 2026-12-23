import Link from "next/link";
import { AlbumScore, albumScore } from "./AlbumScore";
import { COVER_SIZES, CoverImage } from "./CoverImage";
import { IconChevronRight } from "./icons";
import { timeAgo } from "@/lib/utils";
import type { FriendsHub as HubData, CircleAlbum } from "@/lib/friends-hub";
import type { QueueStatus } from "@/lib/listening-queue";
import { ListeningQueueControl } from "./ListeningQueueControl";

const listeners = ({ listeners: [first, ...others] }: CircleAlbum) => (others.length ? `${first.name} + ${others.length}` : first.name);

/** What friends scored last. Sits beside the list of friends on wide screens. */
export function LatestScores({ recent }: { recent: HubData["recent"] }) {
  return (
    <section aria-labelledby="recent-friend-ratings">
      <h2 id="recent-friend-ratings" className="mb-3 section-title">Latest Scores</h2>
      {recent.length ? (
        <ul className="list-group [--row-inset:4.75rem]">
          {recent.map((entry) => (
            <li key={`${entry.person.id}:${entry.album.id}`}>
              <Link href={`/album/${entry.album.id}/compare/${entry.person.id}`} className="list-row">
                <CoverImage url={entry.album.cover_image_url} alt="" className="size-12 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate album-name">{entry.album.title}</span>
                  <span className="block truncate text-sm text-muted">{entry.person.name}, <time dateTime={entry.at}>{timeAgo(entry.at)}</time></span>
                </span>
                <AlbumScore tier score={entry.score} className="text-lg leading-6" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="card text-sm text-muted">Shared ratings will show up here. Private ratings stay private.</p>
      )}
    </section>
  );
}

/** What to play next, going by your friends' scores. */
export function FriendsHub({ data, savedQueue = {} }: { data: HubData; savedQueue?: Record<string, QueueStatus> }) {
  return (
    <>
      <section aria-labelledby="friend-discoveries">
        <h2 id="friend-discoveries" className="section-title">Try These Next</h2>
        <p className="mt-0.5 mb-3 text-sm text-muted">
          {data.discoveries.length ? "Your friends average 8 or higher, and you haven’t scored them yet." : "When friends score something 8 or higher that you haven’t, it lands here."}
        </p>
        {data.discoveries.length > 0 && (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:gap-x-8">
            {data.discoveries.map((pick, index) => (
              <li key={pick.album.id} className="flex min-w-0 flex-col">
                <Link href={`/album/${pick.album.id}`} className="group mb-3 block">
                  <CoverImage sizes={COVER_SIZES.grid} url={pick.album.cover_image_url} alt="" priority={index < 2} className="aspect-square w-full" />
                  <div className="mt-2 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate album-name text-sm group-hover:underline" title={pick.album.title}>{pick.album.title}</h3>
                      <p className="truncate text-xs text-muted">{pick.album.artist}</p>
                    </div>
                    <AlbumScore score={pick.average} className="text-base leading-5" />
                  </div>
                  <p className="truncate text-xs text-muted">{listeners(pick)}</p>
                </Link>
                <div className="mt-auto"><ListeningQueueControl compact albumId={pick.album.id} initialStatus={savedQueue[pick.album.id] ?? null} /></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
        <section aria-labelledby="circle-favourites">
          <h2 id="circle-favourites" className="mb-3 section-title">Loved by Friends</h2>
          {data.favourites.length ? (
            <ul className="list-group [--row-inset:4.75rem]">
              {data.favourites.map((pick) => (
                <li key={pick.album.id}>
                  <Link href={`/album/${pick.album.id}`} className="list-row">
                    <CoverImage url={pick.album.cover_image_url} alt="" className="size-12 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate album-name">{pick.album.title}</span>
                      <span className="block truncate text-sm text-muted">{pick.album.artist}</span>
                    </span>
                    <span className="min-w-0 max-w-[40%] text-right">
                      <AlbumScore score={pick.average} className="text-lg leading-6" />
                      <span className="block truncate text-xs text-muted">{listeners(pick)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="card text-sm text-muted">Albums appear here once a friend scores them 8 or higher.</p>
          )}
        </section>

        {data.split && (
          <section aria-labelledby="biggest-split">
            <h2 id="biggest-split" className="mb-3 section-title">Agree to Disagree</h2>
            <div className="list-group">
              <Link href={`/album/${data.split.album.id}`} className="list-row">
                <CoverImage url={data.split.album.cover_image_url} alt="" className="size-14 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate album-name">{data.split.album.title}</span>
                  <span className="block text-sm text-muted">You and {data.split.person.name} are furthest apart here</span>
                </span>
              </Link>
              <dl className="grid grid-cols-2 px-4 py-4 text-center">
                <div className="flex flex-col-reverse"><dt className="text-sm text-muted">You</dt><dd className="stat">{albumScore(data.split.mine)}</dd></div>
                <div className="flex min-w-0 flex-col-reverse"><dt className="truncate text-sm text-muted">{data.split.person.name}</dt><dd className="stat text-muted">{albumScore(data.split.theirs)}</dd></div>
              </dl>
              <Link href={`/album/${data.split.album.id}/compare/${data.split.person.id}`} className="list-row justify-between text-accent-ink">
                Compare Track by Track
                <IconChevronRight size={16} className="shrink-0 text-muted" />
              </Link>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
