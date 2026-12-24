"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/** Quick off the mark with a soft landing, as iPhone apps open. */
const FLIGHT: KeyframeAnimationOptions = { duration: 450, easing: "cubic-bezier(0.32, 0.72, 0, 1)", fill: "both" };
/** How long a page you go back to gets to put its scroll position back, in frames. */
const SETTLE = 12;

type Box = { x: number; y: number; size: number };
type Start = { id: string; src: string; box: Box; radius: number; shadow: string };
type Flight = { end: () => void; now: () => Start | null };

const albumId = (path: string) => path.match(/^\/album\/([0-9a-f-]{36})$/i)?.[1] ?? null;
const hero = () => document.querySelector<HTMLElement>(".sleeve-cover");
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where it is on screen, or will be once the page around it has finished moving in. */
function boxOf(el: Element): Box {
  const { x, y, width } = el.getBoundingClientRect();
  const box = { x, y, size: width };
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { transform } = getComputedStyle(p);
    if (transform === "none") continue;
    const moved = new DOMMatrix(transform);
    box.x -= moved.m41;
    box.y -= moved.m42;
  }
  return box;
}

/** At least half of it is on screen. */
function inView({ x, y, size }: Box) {
  const seen = (from: number, room: number) => Math.min(from + size, room) - Math.max(from, 0);
  return size > 0 && seen(x, window.innerWidth) > size / 2 && seen(y, window.innerHeight) > size / 2;
}

function startFrom(id: string, image: HTMLImageElement | null | undefined): Start | null {
  // Nothing to carry when it's missing or still loading.
  if (!image?.complete || !image.naturalWidth) return null;
  const box = boxOf(image);
  if (!inView(box)) return null;
  const { borderRadius, boxShadow } = getComputedStyle(image);
  return { id, src: image.currentSrc || image.src, box, radius: parseFloat(borderRadius) || 0, shadow: boxShadow };
}

/** The cover that belongs to a link: inside it, or beside it in a list row. Never someone's photo. */
function coverOf(link: Element) {
  const cover = "img[data-cover]";
  return link.querySelector<HTMLImageElement>(cover) ?? link.closest("li")?.querySelector<HTMLImageElement>(cover) ?? null;
}

const coversOf = (id: string) =>
  [...document.querySelectorAll(`main a[href="/album/${id}"]`)].map(coverOf).filter((image) => image != null);

/** The same album can be on a page twice, so go back to the one nearest to where you opened it. */
function nearest(covers: HTMLImageElement[], to: Box | null) {
  const apart = (image: HTMLImageElement) => {
    const box = boxOf(image);
    return to ? Math.hypot(box.x - to.x, box.y - to.y) : 0;
  };
  return covers.filter((image) => inView(boxOf(image))).sort((a, b) => apart(a) - apart(b))[0] ?? null;
}

/**
 * Carries a copy of the cover from `start` to wherever `find` says, over the top of the page.
 * The real one stays hidden until the copy has landed and the real picture has loaded.
 */
function fly(start: Start, find: () => HTMLElement | null, onEnd: () => void): Flight {
  const copy = document.createElement("img");
  copy.src = start.src;
  copy.alt = "";
  copy.setAttribute("aria-hidden", "true");
  copy.className = "cover-flight";
  let animations: Animation[] = [];
  let hidden: HTMLElement | null = null;
  let frame = 0;
  let ended = false;

  const place = ({ x, y, size }: Box) => {
    copy.style.left = `${x + window.scrollX}px`;
    copy.style.top = `${y + window.scrollY}px`;
    copy.style.width = copy.style.height = `${size}px`;
  };
  /** The page can swap its outline for the real thing on the way, so hide whichever is there. */
  const hide = (el: HTMLElement | null) => {
    if (el === hidden) return;
    hidden?.removeAttribute("data-cover-away");
    el?.setAttribute("data-cover-away", "");
    hidden = el;
  };
  const end = () => {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    animations.forEach((animation) => animation.cancel());
    hide(null);
    copy.remove();
    onEnd();
  };

  const land = () => {
    const target = hidden?.isConnected ? hidden : find();
    if (!target) return end();
    hide(target);
    const image = target instanceof HTMLImageElement ? target : target.querySelector("img");
    const flying = animations.some((animation) => animation.playState === "running");
    const waiting = image ? !image.complete : target.classList.contains("skeleton");
    if (!flying && !waiting) return end();
    if (!flying) place(boxOf(target));
    frame = requestAnimationFrame(land);
  };

  const take = (target: HTMLElement) => {
    const to = boxOf(target);
    const look = getComputedStyle(target instanceof HTMLImageElement ? target : (target.querySelector("img") ?? target));
    // The album page's outline has no shadow of its own to copy.
    const shadow = look.getPropertyValue("--cover-shadow") || look.boxShadow;
    place(to);
    document.body.append(copy);
    const scale = start.box.size / to.size;
    animations = [
      copy.animate({ transform: [`translate(${start.box.x - to.x}px, ${start.box.y - to.y}px) scale(${scale})`, "none"] }, FLIGHT),
      // Apart from the movement, which then stays smooth while the new page is busy.
      copy.animate({ borderRadius: [`${start.radius / scale}px`, look.borderRadius], boxShadow: [start.shadow, shadow] }, FLIGHT),
    ];
    land();
  };

  const settle = (left: number) => {
    const target = find();
    if (target) return take(target);
    if (left === 0) return end();
    frame = requestAnimationFrame(() => settle(left - 1));
  };

  // From the next frame, as the browser may yet scroll the new page. Until there's somewhere
  // to go nothing shows, so a cover that has scrolled out of view simply doesn't move.
  hide(find());
  frame = requestAnimationFrame(() => settle(SETTLE));

  return {
    end,
    now: () => {
      const { x, y, width } = copy.getBoundingClientRect();
      const { borderRadius, boxShadow } = getComputedStyle(copy);
      const box = { x, y, size: width };
      return inView(box) ? { ...start, box, radius: (parseFloat(borderRadius) || 0) * (width / copy.offsetWidth), shadow: boxShadow } : null;
    },
  };
}

/**
 * An album's cover moves from the page you tapped it on into its place on the album page, and
 * back again. It only watches: links and Back work the same without it. React's own
 * ViewTransition can't do this here, because it skips Back and needs the album page to be
 * ready at once, without its loading outline.
 */
export function CoverFlight() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  const start = useRef<Start | null>(null);
  const flight = useRef<Flight | null>(null);
  /** Where the album on screen was opened from. */
  const opened = useRef<{ id: string; box: Box } | null>(null);

  useEffect(() => {
    let pressedBack = -Infinity;
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest("a") : null;
      if (!link) return;
      if (link.getAttribute("aria-label") === "Back") pressedBack = e.timeStamp;
      start.current = null;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target || link.origin !== window.location.origin) return;
      const id = albumId(link.pathname);
      // A link to one track opens the scoring sheet, which would cover it.
      if (id && !link.hash && !reducedMotion()) start.current = startFrom(id, coverOf(link));
    };
    const onPopState = (e: PopStateEvent) => {
      const { pathname: going } = window.location;
      if (going === shown.current) return;
      start.current = null;
      // A swipe back already slides the whole page. Browsers that can't tell us about that
      // only get the movement from our own button.
      if (e.hasUAVisualTransition ?? e.timeStamp - pressedBack > 1000) return;
      if (reducedMotion() || document.querySelector("dialog[open]")) return;
      const from = albumId(shown.current);
      const to = albumId(going);
      if (from) start.current = flight.current?.now() ?? startFrom(from, hero()?.querySelector("img"));
      else if (to) start.current = startFrom(to, nearest(coversOf(to), null));
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPopState, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPopState, true);
      flight.current?.end();
    };
  }, []);

  // Before the new page is painted, so the cover is never in two places.
  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    const left = albumId(shown.current);
    shown.current = pathname;
    const from = start.current;
    start.current = null;
    flight.current?.end();
    const landed = () => {
      flight.current = null;
    };
    const here = albumId(pathname);
    if (here) {
      opened.current = from && from.id === here ? { id: here, box: from.box } : null;
      if (opened.current) flight.current = fly(from!, hero, landed);
    } else if (from && from.id === left && coversOf(left).length > 0) {
      const near = opened.current?.id === left ? opened.current.box : null;
      flight.current = fly(from, () => nearest(coversOf(left), near), landed);
    }
  }, [pathname]);

  return null;
}
