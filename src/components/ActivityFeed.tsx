"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { ReactionBar } from "@/components/ReactionBar";
import { ScoreStack } from "@/components/ScoreBadge";
import { timeAgo } from "@/lib/utils";
import type { ActivityItem } from "@/lib/activity";

// Friend activity has no per-user record to delete (it's derived live from
// ratings/comments/albums/friendships), so "Clear" just hides anything at or
// before this moment — new activity still shows up afterward.
const CLEARED_KEY = "bazcario:activityClearedBefore";

function linkFor(item: ActivityItem): string {
  if (item.type === "friend") return `/friends/${item.actor.id}`;
  if (item.album) {
    return item.type === "rating"
      ? `/album/${item.album.id}/compare/${item.actor.id}`
      : `/album/${item.album.id}`;
  }
  return "/";
}

/** What they did, in the row's second line. */
function what(item: ActivityItem): string {
  const album = item.album?.title ?? "an album";
  switch (item.type) {
    case "rating":
      return `Rated ${album}`;
    case "comment":
      return `Commented on ${album}`;
    case "album":
      return `Added ${album}`;
    case "friend":
      return "Became your friend";
    case "listen":
      return `${item.relisten ? "Relistened to" : "Listened to"} ${album}`;
  }
}

/** When this person last pressed Clear, and a way to do it now. */
function useCleared() {
  const [clearedBefore, setClearedBefore] = useState(0);

  useEffect(() => {
    // localStorage isn't available during SSR, so the cleared-before cutoff
    // must be read post-mount rather than in a lazy initializer.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setClearedBefore(Number(localStorage.getItem(CLEARED_KEY) ?? 0));
    } catch {
      // ignore
    }
  }, []);

  function clear() {
    const now = Date.now();
    try {
      localStorage.setItem(CLEARED_KEY, String(now));
    } catch {
      // ignore
    }
    setClearedBefore(now);
  }

  return { isNew: (item: ActivityItem) => new Date(item.at).getTime() > clearedBefore, clear };
}

function ActivityRow({ item, index }: { item: ActivityItem; index: number }) {
  const scored = (item.type === "rating" || item.type === "listen") && item.score != null;
  return (
    <li className="list-in" style={{ animationDelay: `${Math.min(index, 12) * 40}ms` }}>
      <Link href={linkFor(item)} className="list-row">
        <Avatar url={item.actor.avatar} name={item.actor.name} size={44} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold text-ink lg:text-sm">{item.actor.name ?? "A friend"}</span>
          <span className="line-clamp-2 text-sm text-muted lg:text-xs">{what(item)}</span>
          {item.text ? <span className="block truncate text-sm text-body lg:text-xs">&ldquo;{item.text}&rdquo;</span> : null}
        </span>
        {item.album?.cover ? <CoverImage url={item.album.cover} alt="" className="size-11 shrink-0" /> : null}
        <ScoreStack score={scored ? item.score : null} note={<span suppressHydrationWarning>{timeAgo(item.at)}</span>} className="min-w-12" />
      </Link>
      {item.reactionTarget ? (
        // Under the words, not under the face. The row already has its line.
        <div className="-mt-1 pr-4 pb-2 pl-[3.875rem] [&>div]:mt-0 [&>div]:border-0 [&>div]:pt-0">
          <ReactionBar target={item.reactionTarget} initial={item.reactions ?? []} />
        </div>
      ) : null}
    </li>
  );
}

/** The latest few, as rows for a `list-group`, with a button for the rest. */
export function ActivityRows({ items, limit }: { items: ActivityItem[]; limit: number }) {
  const { isNew } = useCleared();
  const [expanded, setExpanded] = useState(false);
  const available = items.filter(isNew);

  if (available.length === 0) {
    return (
      <li className="list-row text-sm text-muted">
        {items.length > 0 ? "You’re all caught up." : (
          <span>
            No friend activity yet.{" "}
            <Link href="/friends" className="text-accent-ink hover:underline">Add friends</Link>
          </span>
        )}
      </li>
    );
  }
  return (
    <>
      {(expanded ? available : available.slice(0, limit)).map((item, i) => <ActivityRow key={item.id} item={item} index={i} />)}
      {available.length > limit ? (
        <li>
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="list-row min-h-11 justify-center text-sm font-medium text-accent-ink">
            {expanded ? "Show Less" : `Show ${available.length - limit} More`}
          </button>
        </li>
      ) : null}
    </>
  );
}

/** The whole feed, on the Activity page. */
export function ActivityFeed({ items, title = "Activity", showClear = true }: { items: ActivityItem[]; title?: string; showClear?: boolean }) {
  const { isNew, clear } = useCleared();
  const available = items.filter(isNew);
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-3 px-1">
        <h2 className="section-title">{title}</h2>
        {showClear && available.length > 0 ? (
          <button type="button" onClick={clear} className="see-all">Clear</button>
        ) : null}
      </div>
      <ul className="list-group [--row-inset:4.5rem]">
        <ActivityRows items={items} limit={items.length} />
      </ul>
    </section>
  );
}
