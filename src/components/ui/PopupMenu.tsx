"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";

/** The least space between the menu and the edge of the screen. */
const EDGE = 12;

/** Lines the menu up with the button's right side, then moves it as far as it takes to stay on the screen. */
function place(menu: HTMLElement, button: HTMLElement) {
  const at = button.getBoundingClientRect();
  menu.style.maxHeight = "";
  // The tab bar is over the bottom of the page.
  const bar = parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || EDGE;
  const below = window.innerHeight - bar - at.bottom - 6;
  const above = at.top - EDGE - 6;
  const up = menu.offsetHeight > below && above > below;
  menu.style.top = up ? "auto" : "calc(100% + 6px)";
  menu.style.bottom = up ? "calc(100% + 6px)" : "auto";
  menu.style.maxHeight = `${Math.max(up ? above : below, 120)}px`;
  const width = document.documentElement.clientWidth;
  const left = at.right - menu.offsetWidth;
  menu.style.right = `${Math.min(0, left - EDGE) || Math.max(0, at.right - (width - EDGE))}px`;
}

/**
 * A button that opens a small menu of `menu-item` links or buttons. Pressing one closes
 * it, as do Escape, a press outside and tabbing away; the arrow keys move through it.
 */
export function PopupMenu({ label, name, button, className, menuClassName, triggerRef, children }: {
  /** The button's accessible name. Leave out when `button` is words. */
  label?: string;
  /** What the menu is for, read out when you reach it. */
  name: string;
  button: ReactNode;
  className: string;
  menuClassName?: string;
  /** The button, for giving it back the focus later. */
  triggerRef?: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const ownTrigger = useRef<HTMLButtonElement>(null);
  const trigger = triggerRef ?? ownTrigger;
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const settle = () => place(menu.current!, trigger.current!);
    settle();
    window.addEventListener("resize", settle);
    return () => window.removeEventListener("resize", settle);
  }, [open, trigger]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") {
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const items = [...menu.current!.querySelectorAll<HTMLElement>(".menu-item:not(:disabled)")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[at < 0 ? (step > 0 ? 0 : items.length - 1) : (at + step + items.length) % items.length]?.focus();
  }

  return (
    <div
      ref={root}
      className="relative shrink-0"
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        // Safari gives no relatedTarget when a tap moves focus nowhere.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={className}
      >
        {button}
      </button>
      {open ? (
        <div
          ref={menu}
          role="group"
          aria-label={name}
          onClick={(e) => {
            if ((e.target as Element).closest(".menu-item")) setOpen(false);
          }}
          className={cn("menu animate-account-menu-in absolute right-0 z-30 w-max min-w-[min(13rem,100vw-2*var(--gutter))] max-w-[calc(100vw-2*var(--gutter))] overflow-y-auto overscroll-contain wrap-anywhere", menuClassName)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
