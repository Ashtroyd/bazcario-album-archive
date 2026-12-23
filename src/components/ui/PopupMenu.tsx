"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A button that opens a small menu of `menu-item` links or buttons. Pressing one closes
 * it, as do Escape, a press outside and tabbing away; the arrow keys move through it.
 */
export function PopupMenu({ label, name, button, className, menuClassName, children }: {
  /** The button's accessible name. Leave out when `button` is words. */
  label?: string;
  /** What the menu is for, read out when you reach it. */
  name: string;
  button: ReactNode;
  className: string;
  menuClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState<"down" | "up" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function onKeyDown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") {
      setOpen(null);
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
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(null);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={label}
        aria-expanded={open != null}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          // Up when the tab bar would cover it.
          setOpen(open ? null : window.innerHeight - box.bottom < 230 && box.top > 280 ? "up" : "down");
        }}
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
            if ((e.target as Element).closest(".menu-item")) setOpen(null);
          }}
          className={cn("menu animate-account-menu-in absolute right-0 z-10", open === "up" ? "bottom-full mb-1.5" : "top-full mt-1.5", menuClassName)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
