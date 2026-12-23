"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The row that stays at the top of a page on phones and tablets: clear at first, then
 * glass with a small title once the page's h1 has scrolled away (`.page-bar` in
 * globals.css). It sticks inside its parent, so it must be a direct child of the page.
 * On computers it's an ordinary row.
 */
export function PageBar({ title, back, ownRow, buttons, className }: {
  /** Shown small once the h1 has gone. The h1 is what screen readers get. */
  title?: ReactNode;
  back?: ReactNode;
  /** Whether the h1 starts under this row: everywhere, on phones only, or never (it shares the row). */
  ownRow?: "always" | "phone";
  buttons?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = ref.current;
    const heading = bar?.parentElement?.querySelector("h1");
    if (!bar || !heading) return;
    let watch: IntersectionObserver | undefined;
    // Again after turning the phone: the space for the clock changes.
    const start = () => {
      watch?.disconnect();
      // Not shown at this width.
      if (!bar.offsetHeight) return;
      // A title under this row turns it to glass on touching it. One beside the buttons
      // does when it has gone, or the glass would cover it.
      const line = bar.offsetHeight - (ownRow ? 4 : 36);
      watch = new IntersectionObserver(
        ([entry]) => {
          const past = entry.boundingClientRect.top < line;
          const gone = past && !entry.isIntersecting;
          bar.toggleAttribute("data-scrolled", gone);
          bar.toggleAttribute("data-glass", gone || (past && ownRow != null && entry.intersectionRatio < 1));
        },
        { rootMargin: `${-line}px 0px 0px`, threshold: [0, 1] },
      );
      watch.observe(heading);
    };
    start();
    window.addEventListener("resize", start);
    return () => {
      watch?.disconnect();
      window.removeEventListener("resize", start);
    };
  }, [title, ownRow]);

  return (
    <div ref={ref} data-own-row={ownRow} className={cn("page-bar grid", className)}>
      <div className="flex min-w-0">{back}</div>
      <div aria-hidden className="page-bar-title">{title}</div>
      <div className="flex items-center justify-end gap-2.5">{buttons}</div>
    </div>
  );
}
