"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, type ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { Avatar } from "@/components/Avatar";
import { UnreadBadge } from "@/components/UnreadBadge";
import {
  IconBell,
  IconCalendar,
  IconChart,
  IconGrid,
  IconHeadphones,
  IconHeart,
  IconHome,
  IconList,
  IconMusic,
  IconPie,
  IconPlus,
  IconQueue,
  IconReplay,
  IconUsers,
} from "@/components/icons";
import { cn } from "@/lib/utils";

export type SidebarFriend = { id: string; name: string; avatar: string | null };

type Item = { href: string; label: string; Icon: (props: { size?: number; className?: string }) => ReactNode; tour?: string };

const MAIN: Item[] = [
  { href: "/", label: "Home", Icon: IconHome },
  { href: "/friends", label: "Friends", Icon: IconUsers, tour: "friends-nav" },
  { href: "/activity", label: "Activity", Icon: IconBell, tour: "activity-nav" },
];
const LIBRARY: Item[] = [
  { href: "/albums", label: "Albums", Icon: IconGrid, tour: "library-nav" },
  { href: "/songs", label: "Songs", Icon: IconMusic },
  { href: "/queue", label: "Queue", Icon: IconQueue },
  { href: "/diary", label: "Diary", Icon: IconCalendar },
  { href: "/lists", label: "Lists", Icon: IconList },
  { href: "/charts", label: "Charts", Icon: IconChart },
];
const YOU: Item[] = [
  { href: "/stats", label: "Stats", Icon: IconPie },
  { href: "/listening", label: "Listening", Icon: IconHeadphones },
  { href: "/favourites", label: "Monthly Favourites", Icon: IconHeart },
  { href: "/recap", label: "Recap", Icon: IconReplay },
];

function isCurrent(href: string, pathname: string) {
  if (href === "/") return pathname === "/";
  if (href === "/albums" && pathname.startsWith("/album/") && pathname !== "/album/new") return true;
  if (href === "/activity" && /^\/(notifications|announcements)/.test(pathname)) return true;
  return pathname === href || pathname.startsWith(`${href}/`);
}

const row = "flex min-h-11 items-center gap-2.5 rounded-[0.625rem] px-2.5 text-sm text-ink transition-colors dense:min-h-9 dense:text-[0.875rem]";

/** The sidebar, from 1024px. Smaller screens get BottomNav. */
export function AppNav({ friends }: { friends: Promise<SidebarFriend[]> }) {
  const pathname = usePathname();

  const link = ({ href, label, Icon, tour }: Item) => {
    const current = isCurrent(href, pathname);
    return (
      <li key={href}>
        <Link
          href={href}
          data-tour={tour}
          aria-current={current ? "page" : undefined}
          className={cn(row, current ? "bg-ivory font-semibold" : "hover:bg-ivory")}
        >
          <Icon size={18} className={cn("shrink-0", current && "text-accent")} />
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {href === "/activity" ? <UnreadBadge plain /> : null}
        </Link>
      </li>
    );
  };

  return (
    <div className="sticky top-0 z-30 hidden h-dvh w-56 shrink-0 flex-col border-r-[0.5px] border-line bg-sidebar lg:flex">
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-4 pb-3 [scrollbar-width:thin]">
        <div className="mb-2 flex items-center justify-between pl-2.5">
          <Link href="/" className="rounded-md text-base font-bold tracking-[-0.012em] text-ink">
            Archive
          </Link>
          <Link
            href="/album/new"
            data-tour="add-album"
            aria-label="Add album"
            title="Add album"
            aria-current={pathname === "/album/new" ? "page" : undefined}
            className="grid size-11 place-items-center rounded-full bg-transparent text-ink transition-colors hover:bg-ivory dense:size-8"
          >
            <IconPlus size={18} />
          </Link>
        </div>
        <ul>{MAIN.map(link)}</ul>
        <Heading>Library</Heading>
        <ul aria-label="Library">{LIBRARY.map(link)}</ul>
        <Heading>You</Heading>
        <ul aria-label="You">{YOU.map(link)}</ul>
        <Suspense fallback={null}>
          <Friends friends={friends} pathname={pathname} />
        </Suspense>
      </nav>
      <div className="mx-3 border-t-[0.5px] border-line py-2">
        <AccountMenu variant="sidebar" />
      </div>
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <p aria-hidden className="px-2.5 pt-4 pb-1 text-xs font-semibold text-muted">{children}</p>;
}

/** Arrives after the page, like the unread count. */
function Friends({ friends, pathname }: { friends: Promise<SidebarFriend[]>; pathname: string }) {
  const list = use(friends);
  if (!list.length) return null;
  return (
    <>
      <Heading>Friends</Heading>
      <ul aria-label="Friends">
        {list.map((friend) => {
          const current = pathname.startsWith(`/friends/${friend.id}`);
          return (
            <li key={friend.id}>
              <Link
                href={`/friends/${friend.id}`}
                aria-current={current ? "page" : undefined}
                className={cn(row, "px-2", current ? "bg-ivory font-semibold" : "hover:bg-ivory")}
              >
                <Avatar url={friend.avatar} name={friend.name} size={26} />
                <span className="min-w-0 truncate">{friend.name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
