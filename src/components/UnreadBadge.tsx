"use client";

import { createContext, startTransition, Suspense, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** `at` is the server's time (ms) when the count was asked for. */
type Unread = { count: Promise<number>; at: number };
type Seen = { left: number; at: number };

const UnreadContext = createContext<{ unread: Unread; seen: Seen | null; markSeen: (seen: Seen) => void } | null>(null);

/**
 * The layout's count stays as it was while you move between pages, so opening
 * Updates replaces it here. Whichever the server made last wins: a newer layout
 * beats an old visit, even when Back brings that visit's page out of the cache.
 */
export function UnreadProvider({ unread, children }: { unread: Unread; children: ReactNode }) {
  const [seen, setSeen] = useState<Seen | null>(null);
  // A transition, so a badge still streaming in isn't thrown away mid-hydration.
  const markSeen = useCallback((next: Seen) => startTransition(() => setSeen(next)), []);
  const value = useMemo(() => ({ unread, seen, markSeen }), [unread, seen, markSeen]);
  return <UnreadContext value={value}>{children}</UnreadContext>;
}

/** Shown with Updates once everything there is marked as seen. `left` is what still needs an answer. */
export function UnreadSeen({ left, at }: Seen) {
  const markSeen = use(UnreadContext)?.markSeen;
  useEffect(() => markSeen?.({ left, at }), [markSeen, left, at]);
  return null;
}

type Props = { className?: string; /** Quiet number for the sidebar, instead of the red dot. */ plain?: boolean };

function Badge({ className, plain }: Props) {
  const context = use(UnreadContext);
  if (!context) return null;
  const { unread, seen } = context;
  const count = seen && seen.at >= unread.at ? seen.left : use(unread.count);
  if (count === 0) return null;
  if (plain) {
    return (
      <span aria-label={`${count} unread`} className={cn("text-xs text-muted tabular-nums", className)}>
        {count > 99 ? "99+" : count}
      </span>
    );
  }
  return (
    <span
      aria-label={`${count} unread`}
      className={cn(
        "absolute flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-badge px-1 text-[11px] leading-none font-semibold text-white",
        className,
      )}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Unread count on the Activity link. Appears when the count arrives, so pages don't wait for it. */
export function UnreadBadge(props: Props) {
  return (
    <Suspense fallback={null}>
      <Badge {...props} />
    </Suspense>
  );
}
