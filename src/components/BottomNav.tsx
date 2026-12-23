"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { UnreadBadge } from "@/components/UnreadBadge";
import { IconBell, IconHome, IconLibrary, IconPlus, IconUsers } from "@/components/icons";
import { navSection } from "@/components/nav-section";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: "Home", Icon: IconHome, section: "home", tour: undefined },
  { href: "/albums", label: "Library", Icon: IconLibrary, section: "library", tour: "library-nav" },
  { href: "/friends", label: "Friends", Icon: IconUsers, section: "friends", tour: "friends-nav" },
  { href: "/activity", label: "Activity", Icon: IconBell, section: "activity", tour: "activity-nav" },
] as const;

type Rect = { left: number; width: number };

/**
 * The floating glass tab bar, below 1024px, with Add as its own round button.
 * Press and slide: a pill tracks your finger between tabs, and lifting opens the
 * one it's on. A normal tap opens at once.
 */
export function BottomNav({ unread }: { unread: Promise<number> }) {
  const pathname = usePathname();
  const router = useRouter();
  const section = navSection(pathname);

  const containerRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const draggingRef = useRef(false);
  // Mirrors dragHref synchronously so endDrag reads the live value even
  // when pointerup lands in the same batch as the last pointermove.
  const dragHrefRef = useRef<string | null>(null);
  // Lifting a finger also sends a click; without this it would open the tab twice.
  const liftedAt = useRef(-1000);

  const [dragHref, setDragHref] = useState<string | null>(null);
  const [dragRect, setDragRect] = useState<Rect | null>(null);
  const [dragVisible, setDragVisible] = useState(false);

  function rectFor(href: string): Rect | null {
    const el = itemRefs.current.get(href);
    const container = containerRef.current;
    if (!el || !container) return null;
    const elRect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    return { left: elRect.left - containerRect.left, width: elRect.width };
  }

  function hrefAtX(clientX: number): string | null {
    let closest: string | null = null;
    let closestDist = Infinity;
    for (const item of ITEMS) {
      const el = itemRefs.current.get(item.href);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      const dist = Math.abs(clientX - (r.left + r.width / 2));
      if (dist < closestDist) {
        closestDist = dist;
        closest = item.href;
      }
    }
    return closest;
  }

  function handlePointerDown(e: React.PointerEvent<HTMLAnchorElement>, href: string) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    draggingRef.current = true;
    dragHrefRef.current = href;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragHref(href);
    setDragRect(rectFor(href));
    setDragVisible(true);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    const href = hrefAtX(e.clientX);
    if (href && href !== dragHrefRef.current) {
      dragHrefRef.current = href;
      setDragHref(href);
      setDragRect(rectFor(href));
    }
  }

  function go(href: string) {
    // The query counts too: tapping Library clears its sort and filters.
    if (href !== window.location.pathname + window.location.search) router.push(href);
    // Tapping the tab you're on goes back to the top.
    else window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function endDrag(open: boolean, at: number) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const landed = dragHrefRef.current;
    dragHrefRef.current = null;
    liftedAt.current = at;
    if (open && landed) go(landed);
    setDragVisible(false);
    // Let the fade-out transition finish before dropping the pill's
    // position, otherwise it snaps back to its last spot mid-fade.
    window.setTimeout(() => {
      setDragRect(null);
      setDragHref(null);
    }, 150);
  }

  const lit = dragHref ?? ITEMS.find((item) => item.section === section)?.href;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-30 px-(--gutter) lg:hidden"
      style={{ bottom: "var(--tabbar-bottom)" }}
    >
      <div className="mx-auto flex max-w-md items-center gap-2.5">
        <nav aria-label="Main" className="glass pointer-events-auto min-w-0 flex-1 rounded-full p-[4px]">
          <div
            ref={containerRef}
            className="relative flex h-[calc(var(--tabbar-size)-8px)] touch-none items-stretch"
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => endDrag(true, e.timeStamp)}
            onPointerCancel={(e) => endDrag(false, e.timeStamp)}
          >
            {dragRect && (
              <div
                className="pointer-events-none absolute inset-y-0 rounded-full bg-ivory transition-[left,width,opacity] duration-200 ease-out motion-reduce:transition-none"
                style={{ left: dragRect.left, width: dragRect.width, opacity: dragVisible ? 1 : 0 }}
              />
            )}
            {ITEMS.map(({ href, label, Icon, section: own, tour }) => (
              <Link
                key={href}
                ref={(el) => {
                  if (el) itemRefs.current.set(href, el);
                }}
                href={href}
                draggable={false}
                data-tour={tour}
                aria-current={own === section ? "page" : undefined}
                onPointerDown={(e) => handlePointerDown(e, href)}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  if (e.timeStamp - liftedAt.current > 500) go(href);
                }}
                className={cn(
                  "relative z-10 flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[min(0.6875rem,13px)] leading-[1.2] font-semibold text-ink transition-colors select-none [-webkit-touch-callout:none]",
                  lit === href && !dragRect && "bg-ivory",
                )}
              >
                <span className="relative">
                  <Icon size={24} filled={lit === href} className={lit === href ? "text-accent" : undefined} />
                  {own === "activity" ? <UnreadBadge unread={unread} className="-top-1 left-3" /> : null}
                </span>
                {label}
              </Link>
            ))}
          </div>
        </nav>
        <Link
          href="/album/new"
          data-tour="add-album"
          aria-label="Add album"
          aria-current={pathname === "/album/new" ? "page" : undefined}
          className="pointer-events-auto grid size-(--tabbar-size) shrink-0 place-items-center rounded-full bg-accent-strong text-on-accent transition active:scale-[0.96]"
          style={{ boxShadow: "var(--shadow-float)" }}
        >
          <IconPlus size={27} />
        </Link>
      </div>
    </div>
  );
}
