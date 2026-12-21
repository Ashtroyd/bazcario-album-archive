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
    <span aria-hidden className="flex h-3 items-end gap-0.5">
      {["-0.9s", "-0.3s", "-0.6s"].map((delay) => (
        <span key={delay} className="now-playing-bar h-full w-0.5 rounded-full bg-sage" style={{ animationDelay: delay }} />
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

/** One friend's track. `showFriend` is off on their own profile. */
export function NowPlayingCard({ item, showFriend = true }: { item: FriendListening; showFriend?: boolean }) {
  return (
    <div className="surface-panel flex h-full flex-col gap-2 p-3">
      <div className="flex min-h-6 items-center justify-between gap-3 text-xs">
        {showFriend ? (
          <Link
            href={`/friends/${item.userId}`}
            className="-my-1.5 flex min-h-11 min-w-0 items-center gap-2 font-medium text-ink hover:underline sm:min-h-9"
          >
            <span className="shrink-0"><Avatar url={item.avatarUrl} name={item.name} size={24} /></span>
            <span className="truncate">{item.name ?? "A friend"}</span>
          </Link>
        ) : (
          <span className="eyebrow">Listening</span>
        )}
        <span className="shrink-0"><When item={item} /></span>
      </div>
      <TrackLink item={item} className="group flex min-w-0 items-center gap-3">
        <CoverImage url={item.coverUrl} alt="" className="h-14 w-14 shrink-0 rounded-lg" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-ink group-hover:underline">{item.track}</span>
          <span className="block truncate text-xs text-muted">{item.artist}</span>
          {item.album ? <span className="block truncate text-xs text-muted">{item.album}</span> : null}
        </span>
      </TrackLink>
    </div>
  );
}

/** Friends who share their listening. Nothing at all when nobody has played anything today. */
export function NowPlayingStrip({ initial }: { initial: FriendListening[] }) {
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

  if (items.length === 0) return null;
  return (
    <section className="space-y-3" aria-labelledby="now-playing">
      <h2 id="now-playing" className="font-serif text-xl font-semibold text-ink">
        Friends are listening
      </h2>
      <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {items.map((item) => (
          <li key={item.userId} className={items.length === 1 ? "w-full max-w-md" : "w-72 max-w-[85%] shrink-0 snap-start"}>
            <NowPlayingCard item={item} />
          </li>
        ))}
      </ul>
    </section>
  );
}
