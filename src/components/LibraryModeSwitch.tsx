import Link from "next/link";
import { cn } from "@/lib/utils";

export type LibraryMode = "albums" | "songs" | "queue" | "diary" | "lists" | "charts";

const MODES: { key: LibraryMode; href: string; label: string }[] = [
  { key: "albums", href: "/albums", label: "Albums" },
  { key: "songs", href: "/songs", label: "Songs" },
  { key: "queue", href: "/queue", label: "Queue" },
  { key: "diary", href: "/diary", label: "Diary" },
  { key: "lists", href: "/lists", label: "Lists" },
  { key: "charts", href: "/charts", label: "Charts" },
];

export function LibraryModeSwitch({ active }: { active: LibraryMode }) {
  return (
    <nav aria-label="Library type" className="max-w-full overflow-x-auto">
      <div className="inline-flex rounded-full bg-ivory p-1">
        {MODES.map((mode) => (
          <Link
            key={mode.key}
            href={mode.href}
            aria-current={active === mode.key ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-sm whitespace-nowrap transition-colors",
              active === mode.key ? "bg-surface text-ink shadow-[var(--shadow-soft)]" : "text-muted hover:text-ink",
            )}
          >
            {mode.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
