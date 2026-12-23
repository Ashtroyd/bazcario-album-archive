"use client";

import Link from "next/link";

export type LibraryMode = "albums" | "songs" | "queue" | "diary" | "lists" | "charts";

const MODES: { key: LibraryMode; href: string; label: string }[] = [
  { key: "albums", href: "/albums", label: "Albums" },
  { key: "songs", href: "/songs", label: "Songs" },
  { key: "queue", href: "/queue", label: "Queue" },
  { key: "diary", href: "/diary", label: "Diary" },
  { key: "lists", href: "/lists", label: "Lists" },
  { key: "charts", href: "/charts", label: "Charts" },
];

/** Where to go within the library, on phones and tablets. The sidebar covers it from 1024px. */
export function LibraryModeSwitch({ active }: { active: LibraryMode }) {
  return (
    <nav aria-label="Library" className="w-full min-w-0 lg:hidden">
      <div className="pill-row">
        {MODES.map((mode) => (
          <Link
            key={mode.key}
            // Brings the current pill into view without moving the page.
            ref={active === mode.key ? centre : undefined}
            href={mode.href}
            aria-current={active === mode.key ? "page" : undefined}
            className="pill"
          >
            {mode.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

function centre(pill: HTMLAnchorElement | null) {
  const row = pill?.parentElement;
  if (!pill || !row) return;
  const box = row.getBoundingClientRect();
  const own = pill.getBoundingClientRect();
  row.scrollLeft += own.left + own.width / 2 - (box.left + box.width / 2);
}
