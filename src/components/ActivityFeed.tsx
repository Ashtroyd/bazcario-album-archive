"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { ReactionBar } from "@/components/ReactionBar";
import { ScoreBadge } from "@/components/ScoreBadge";
import {
  IconHeadphones,
  IconStar,
  IconComment,
  IconPlus,
  IconUserPlus,
} from "@/components/icons";
import { timeAgo } from "@/lib/utils";
import type { ActivityItem } from "@/lib/activity";

// Friend activity has no per-user record to delete (it's derived live from
// ratings/comments/albums/friendships), so "Clear" just hides anything at or
// before this moment — new activity still shows up afterward.
const CLEARED_KEY = "bazcario:activityClearedBefore";

const ICON: Record<
  ActivityItem["type"],
  (props: { className?: string; size?: number }) => React.ReactElement
> = {
  rating: IconStar,
  comment: IconComment,
  album: IconPlus,
  friend: IconUserPlus,
  listen: IconHeadphones,
};

function linkFor(item: ActivityItem): string {
  if (item.type === "friend") return `/friends/${item.actor.id}`;
  if (item.album) {
    return item.type === "rating"
      ? `/album/${item.album.id}/compare/${item.actor.id}`
      : `/album/${item.album.id}`;
  }
  return "/";
}

function Verb({ item }: { item: ActivityItem }) {
  switch (item.type) {
    case "rating":
      return (
        <>
          rated <span className="font-medium">{item.album?.title}</span>
        </>
      );
    case "comment":
      return (
        <>
          commented on{" "}
          <span className="font-medium">{item.album?.title ?? "an album"}</span>
        </>
      );
    case "album":
      return (
        <>
          added <span className="font-medium">{item.album?.title}</span>
        </>
      );
    case "friend":
      return <>became your friend</>;
    case "listen":
      return (
        <>
          {item.relisten ? "relistened to" : "listened to"}{" "}
          <span className="font-medium">{item.album?.title}</span>
        </>
      );
  }
}

export function ActivityFeed({
  items,
  initialLimit,
  title = "Activity",
  showClear = true,
  viewAllHref,
}: {
  items: ActivityItem[];
  initialLimit?: number;
  title?: string;
  showClear?: boolean;
  viewAllHref?: string;
}) {
  const [clearedBefore, setClearedBefore] = useState(0);
  const [expanded, setExpanded] = useState(false);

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

  const available = items.filter(
    (item) => new Date(item.at).getTime() > clearedBefore,
  );
  const visible =
    initialLimit != null && !expanded
      ? available.slice(0, initialLimit)
      : available;
  const hiddenCount =
    initialLimit == null ? 0 : Math.max(0, available.length - initialLimit);

  function handleClear() {
    const now = Date.now();
    try {
      localStorage.setItem(CLEARED_KEY, String(now));
    } catch {
      // ignore
    }
    setClearedBefore(now);
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-lg font-semibold text-ink">{title}</h2>
        {viewAllHref ? (
          <Link href={viewAllHref} className="text-sm text-accent hover:underline">
            View all →
          </Link>
        ) : showClear && available.length > 0 ? (
          <button
            type="button"
            onClick={handleClear}
            className="rounded-full px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-ivory hover:text-ink"
          >
            Clear
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="card text-sm text-muted">
          No friend activity yet.{" "}
          <Link href="/friends" className="text-accent hover:underline">
            Add friends →
          </Link>
        </div>
      ) : available.length === 0 ? (
        <div className="card text-sm text-muted">You&apos;re all caught up.</div>
      ) : (
        <>
          <ul className="space-y-2">
            {visible.map((item, i) => (
              <li
                key={item.id}
                className="list-in"
                style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
              >
                <div className="surface-item p-3 duration-200 hover:shadow-[var(--shadow-lifted)]">
                <Link
                  href={linkFor(item)}
                  className="flex items-center gap-3"
                >
                  <div className="relative shrink-0">
                    <Avatar
                      url={item.actor.avatar}
                      name={item.actor.name}
                      size={38}
                    />
                    <span className="absolute -right-1 -bottom-1 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-line bg-surface text-body">
                      {ICON[item.type]({ size: 11 })}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-body">
                      <span className="font-medium text-ink">
                        {item.actor.name ?? "A friend"}
                      </span>{" "}
                      <Verb item={item} />
                    </p>
                    {item.text && (
                      <p className="truncate text-xs text-muted">
                        &ldquo;{item.text}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] text-muted">{timeAgo(item.at)}</p>
                  </div>
                  {(item.type === "rating" || item.type === "listen") && item.score != null && (
                    <ScoreBadge score={item.score} className="shrink-0" />
                  )}
                  {item.album?.cover && (
                    <CoverImage
                      url={item.album.cover}
                      alt=""
                      className="h-11 w-11 shrink-0 rounded-md"
                    />
                  )}
                </Link>
                {item.reactionTarget ? (
                  <ReactionBar target={item.reactionTarget} initial={item.reactions ?? []} />
                ) : null}
                </div>
              </li>
            ))}
          </ul>
          {initialLimit != null && available.length > initialLimit ? (
            <button
              type="button"
              onClick={() => setExpanded((value) => !value)}
              className="w-full rounded-lg py-1.5 text-center text-xs font-medium text-muted transition-colors hover:bg-ivory hover:text-ink"
            >
              {expanded ? "Show less" : `Show ${hiddenCount} more`}
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
