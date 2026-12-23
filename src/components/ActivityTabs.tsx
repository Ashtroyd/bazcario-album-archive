import Link from "next/link";

export type ActivityView = "notifications" | "friends" | "releases";

export function ActivityTabs({ active }: { active: ActivityView }) {
  const tabs: { href: string; label: string; value: ActivityView }[] = [
    { href: "/activity", label: "Updates", value: "notifications" },
    { href: "/activity?view=friends", label: "Friends", value: "friends" },
    { href: "/activity?view=releases", label: "Releases", value: "releases" },
  ];

  return (
    <nav
      aria-label="Activity type"
      className="segmented w-full sm:w-96"
    >
      {tabs.map((tab) => (
        <Link key={tab.value} href={tab.href} aria-current={active === tab.value ? "page" : undefined}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
