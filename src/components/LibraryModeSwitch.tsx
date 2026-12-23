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
    <nav aria-label="Library type" className="w-full sm:w-auto">
      <div className="flex bg-ivory p-1">
        {MODES.map((mode) => (
          <Link
            key={mode.key}
            href={mode.href}
            aria-current={active === mode.key ? "page" : undefined}
            className={cn(
              "flex min-h-9 flex-auto items-center justify-center px-1 text-[13px] whitespace-nowrap transition-colors max-[359px]:text-xs sm:px-3.5 sm:text-sm",
              active === mode.key ? "bg-surface font-medium text-ink" : "text-muted hover:text-ink",
            )}
          >
            {mode.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
