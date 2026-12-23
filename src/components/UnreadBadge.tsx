"use client";

import { Suspense, use } from "react";
import { cn } from "@/lib/utils";

type Props = { unread: Promise<number>; className?: string; /** Quiet number for the sidebar, instead of the red dot. */ plain?: boolean };

function Badge({ unread, className, plain }: Props) {
  const count = use(unread);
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
