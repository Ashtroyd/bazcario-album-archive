"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Back and the page's buttons, which stay at the top as you scroll. The name appears
 * between them once the big title has gone underneath.
 */
export function AlbumBar({ title, children }: { title?: string; children: ReactNode }) {
  const bar = useRef<HTMLElement>(null);
  const [passed, setPassed] = useState(false);

  useEffect(() => {
    const heading = bar.current?.parentElement?.querySelector("h1");
    if (!heading) return;
    const top = Math.round(bar.current!.getBoundingClientRect().top + 44);
    const observer = new IntersectionObserver(
      ([entry]) => setPassed(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0) + 1),
      { rootMargin: `-${Math.max(0, Math.min(top, 80))}px 0px 0px` },
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, []);

  return (
    <header ref={bar} data-page-header data-passed={passed || undefined} className="sleeve-bar">
      <div className="flex items-center justify-between gap-3">
        {children}
        {/* The page's h1 says it already. */}
        {title ? (
          <p aria-hidden="true" className={cn("sleeve-bar-name", !passed && "opacity-0")}>{title}</p>
        ) : null}
      </div>
    </header>
  );
}
