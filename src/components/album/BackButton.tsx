"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { IconChevronLeft } from "@/components/icons";

type Entry = { key: string; url: string | null };
type Navigation = { entries: () => Entry[]; currentEntry: Entry | null; traverseTo: (key: string) => unknown };

/** Pages there's no point going back to. */
const SKIP = new Set(["/album/new", "/login"]);

/**
 * Back to the page you came from, with its scroll and filters, or to `href` when this
 * page was the first one opened.
 */
export function BackButton({ href }: { href: string }) {
  function onClick(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const here = window.location.pathname;
    const path = (url: string | null) => (url ? new URL(url).pathname : here);
    const navigation = (window as unknown as { navigation?: Navigation }).navigation;
    if (navigation?.currentEntry) {
      const entries = navigation.entries();
      const at = entries.findIndex((entry) => entry.key === navigation.currentEntry!.key);
      const target = entries.slice(0, Math.max(0, at)).findLast((entry) => path(entry.url) !== here && !SKIP.has(path(entry.url)));
      if (!target) return;
      e.preventDefault();
      navigation.traverseTo(target.key);
      return;
    }
    // Older browsers: the page was loaded at another address, so we got here inside the site.
    const loaded = performance.getEntriesByType("navigation")[0]?.name;
    if (!loaded || path(loaded) === here || SKIP.has(path(loaded))) return;
    e.preventDefault();
    window.history.back();
  }
  return (
    <Link href={href} onClick={onClick} aria-label="Back" title="Back" className="btn-round">
      <IconChevronLeft size={22} />
    </Link>
  );
}
