"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { forgetOthers, getKept, keptNotice, noneKept, subscribeKept, type KeptAlbum } from "@/lib/keptScores";
import { IconX } from "./icons";

/**
 * Says so when a score didn't save after its album page was left, on every page but that one,
 * which has its own message. Putting it away keeps the score. It also has the browser ask before
 * the tab closes or reloads while a score isn't saved yet.
 */
export function KeptScoresToast({ userId }: { userId: string }) {
  const pathname = usePathname();
  const kept = useSyncExternalStore(subscribeKept, useCallback(() => getKept(userId), [userId]), noneKept);
  /** Put away until something changes about that album. */
  const [dismissed, setDismissed] = useState<KeptAlbum[]>([]);
  const albums = Object.entries(kept).filter(([id, album]) => pathname !== `/album/${id}` && !dismissed.includes(album));
  const notice = keptNotice(albums);

  useEffect(() => forgetOthers(userId), [userId]);

  const waiting = Object.keys(kept).length > 0;
  useEffect(() => {
    if (!waiting) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [waiting]);

  return (
    <div role="status" aria-live="polite" aria-atomic="true">
      {notice ? (
        <div className="kept-scores-toast rating-save-toast fixed right-4 left-4 z-40 mx-auto flex max-w-sm items-center gap-1 bg-ink py-2 pr-2 pl-4 text-paper shadow-[var(--shadow-float)] lg:right-6 lg:left-auto lg:w-96">
          <p className="line-clamp-4 min-w-0 flex-1 py-1 text-sm [overflow-wrap:anywhere]">{notice.text}</p>
          <Link href={`/album/${notice.albumId}`} className="flex min-h-11 shrink-0 items-center rounded-full px-3 text-sm font-semibold underline underline-offset-4">
            Open Album
          </Link>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              setDismissed(Object.values(kept));
              // The button is gone, so the keyboard carries on from the page.
              document.getElementById("main-content")?.focus({ preventScroll: true });
            }}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
          >
            <IconX size={16} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
