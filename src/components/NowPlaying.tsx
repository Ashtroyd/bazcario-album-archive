"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import type { FriendListening } from "@/lib/now-playing";
import { timeAgo } from "@/lib/utils";

const REFRESH_MS = 60_000;

function Bars() {
  return (
    <span aria-hidden className="flex h-3.5 items-end gap-0.5">
      {["-0.9s", "-0.3s", "-0.6s"].map((delay) => (
        <span key={delay} className="now-playing-bar h-full w-[3px] rounded-full bg-current" style={{ animationDelay: delay }} />
      ))}
    </span>
  );
}

/** Playing now, or how long ago. */
function When({ item }: { item: FriendListening }) {
  return item.playing ? (
    <span className="flex items-center gap-1.5 font-medium text-sage-ink">
      <Bars />
      Playing now
    </span>
  ) : (
    // The server's and the browser's clocks can fall either side of a minute.
    <span className="text-muted" suppressHydrationWarning>
      Played {timeAgo(item.at)}
    </span>
  );
}

function TrackLink({ item, className, children }: { item: FriendListening; className?: string; children: React.ReactNode }) {
  return item.albumId ? (
    <Link href={`/album/${item.albumId}`} className={className}>
      {children}
    </Link>
  ) : (
    <a href={item.spotifyUrl} target="_blank" rel="noreferrer" className={className}>
      {children}
      <span className="sr-only"> (opens Spotify)</span>
    </a>
  );
}

/** What a friend is playing, on their own profile. */
export function NowPlayingCard({ item, showFriend = true }: { item: FriendListening; showFriend?: boolean }) {
  return (
    <div className="surface-panel flex h-full flex-col gap-2 p-4">
      <div className="flex min-h-6 items-center justify-between gap-3 text-xs">
        {showFriend ? (
          <Link
            href={`/friends/${item.userId}`}
            className="-my-1.5 flex min-h-11 min-w-0 items-center gap-2 font-medium text-ink hover:underline dense:min-h-9"
          >
            <Avatar url={item.avatarUrl} name={item.name} size={24} />
            <span className="truncate">{item.name ?? "A friend"}</span>
          </Link>
        ) : (
          <span className="eyebrow">Listening</span>
        )}
        <span className="shrink-0"><When item={item} /></span>
      </div>
      <TrackLink item={item} className="group flex min-w-0 items-center gap-3 rounded-thumb">
        <CoverImage url={item.coverUrl} alt="" className="h-14 w-14 shrink-0" />
        <span className="min-w-0">
          <span className="block truncate text-base font-semibold text-ink group-hover:underline">{item.track}</span>
          <span className="block truncate text-sm text-muted">{item.artist}</span>
          {item.album ? <span className="block truncate text-xs text-muted">{item.album}</span> : null}
        </span>
      </TrackLink>
    </div>
  );
}

/**
 * Friends who share their listening, as rows for a `list-group`. The row opens the
 * album and the name opens the friend. Nothing at all when nobody has played anything today.
 */
export function NowPlayingRows({ initial }: { initial: FriendListening[] }) {
  const [items, setItems] = useState(initial);

  useEffect(() => {
    let active = true;
    async function refresh() {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch("/api/now-playing", { signal: AbortSignal.timeout(10_000) });
        // Signed out elsewhere: the request lands on the login page instead.
        if (!response.ok || response.redirected) return;
        const body = (await response.json()) as { listening: FriendListening[] };
        if (active) setItems(body.listening);
      } catch {
        // Offline or slow: keep what's shown and try again next time.
      }
    }
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    const onVisible = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return items.map((item) => {
    const name = item.name?.trim() || "A friend";
    return (
      <li key={item.userId} className="list-row transition-colors hover:bg-ivory">
        <CoverImage url={item.coverUrl} alt="" className="size-11 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold lg:text-sm">
            <Link href={`/friends/${item.userId}`} className="relative z-10 hover:underline">{name}</Link>
            {item.playing ? " is listening" : " was listening"}
          </p>
          <TrackLink item={item} className="block truncate text-sm text-muted after:absolute after:inset-0 lg:text-xs">
            {item.track}, {item.artist}
          </TrackLink>
        </div>
        {item.playing ? (
          <span className="shrink-0 px-1 text-accent-ink"><Bars /></span>
        ) : (
          // The server's and the browser's clocks can fall either side of a minute.
          <span className="shrink-0 text-xs text-muted" suppressHydrationWarning>{timeAgo(item.at)}</span>
        )}
      </li>
    );
  });
}
