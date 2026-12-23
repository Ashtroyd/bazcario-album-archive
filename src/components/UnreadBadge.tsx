"use client";

import { Suspense, use } from "react";
import { cn } from "@/lib/utils";

function Badge({ unread, className }: { unread: Promise<number>; className?: string }) {
  const count = use(unread);
  if (count === 0) return null;
  return (
    <span
      aria-label={`${count} unread`}
      className={cn(
        "absolute flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-strong px-1 text-[9px] font-bold text-white ring-2",
        className,
      )}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
}

/** Unread count on the Activity link. Appears when the count arrives, so pages don't wait for it. */
export function UnreadBadge(props: { unread: Promise<number>; className?: string }) {
  return (
    <Suspense fallback={null}>
      <Badge {...props} />
    </Suspense>
  );
}
