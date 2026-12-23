import Link from "next/link";
import { cn } from "@/lib/utils";

export type ActivityView = "notifications" | "friends" | "releases";

export function ActivityTabs({ active }: { active: ActivityView }) {
  const tabs: { href: string; label: string; value: ActivityView }[] = [
    { href: "/activity", label: "Updates", value: "notifications" },
    { href: "/activity?view=friends", label: "Friends", value: "friends" },
    { href: "/activity?view=releases", label: "New releases", value: "releases" },
  ];

  return (
    <nav
      aria-label="Activity type"
      className="inline-flex border border-line bg-surface p-1"
    >
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          href={tab.href}
          aria-current={active === tab.value ? "page" : undefined}
          className={cn(
            "px-3 py-1.5 text-sm whitespace-nowrap transition-colors sm:px-4",
            active === tab.value
              ? "bg-ink text-paper"
              : "text-muted hover:text-ink",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
