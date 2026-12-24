"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Avatar } from "@/components/Avatar";
import { SignOutForm } from "@/components/SignOutForm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";

export type Account = { display_name: string | null; avatar_url: string | null };

const AccountContext = createContext<Account | null>(null);

/** Hands the signed-in person's name and photo to every page header, so none of them ask again. */
export function AccountProvider({ account, children }: { account: Account; children: React.ReactNode }) {
  return <AccountContext value={account}>{children}</AccountContext>;
}

/** `sidebar`: already in the sidebar, so left out of the menu there. */
const LINKS = [
  { href: "/profile", label: "Profile", sidebar: false },
  { href: "/stats", label: "Stats", sidebar: true },
  { href: "/listening", label: "Listening", sidebar: true },
  { href: "/diary", label: "Diary", sidebar: true },
  { href: "/lists", label: "Lists", sidebar: true },
  { href: "/charts", label: "Charts", sidebar: true },
  { href: "/favourites", label: "Monthly Favourites", sidebar: true },
  { href: "/recap", label: "Recap", sidebar: true },
  { href: "/profile#spotify-extension", label: "Spotify Extension", sidebar: false },
];

/**
 * The account button and its menu. "button" is the round photo in a page header;
 * "sidebar" is the row at the foot of the sidebar, whose menu opens upwards.
 */
export function AccountMenu({ variant = "button", className }: { variant?: "button" | "sidebar"; className?: string }) {
  const account = useContext(AccountContext);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;

    function closeOnOutsidePress(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  if (!account) return null;
  const name = account.display_name?.trim() || "Your account";
  const sidebar = variant === "sidebar";

  return (
    <div
      ref={containerRef}
      className={cn("relative", className)}
      onBlur={(event) => {
        // Tabbing out closes it. Safari gives no relatedTarget when a tap moves focus nowhere.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        className={
          sidebar
            ? "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[0.625rem] px-2 text-left text-sm font-semibold text-ink transition-colors hover:bg-ivory"
            : "grid size-(--bar-row) cursor-pointer place-items-center rounded-full"
        }
      >
        {/* The words are the button's name, so what you see and what's read out agree. */}
        <span aria-hidden><Avatar url={account.avatar_url} name={account.display_name} size={sidebar ? 28 : 38} /></span>
        <span className={sidebar ? "min-w-0 truncate" : "sr-only"}>{name}</span>
        <span className="sr-only">, account menu</span>
      </button>

      {open ? (
        <div
          id={menuId}
          role="group"
          aria-label="Account"
          style={{ "--menu-origin": sidebar ? "bottom left" : "top right" } as CSSProperties}
          className={cn(
            "menu animate-account-menu-in absolute z-50 w-64 overflow-y-auto overscroll-contain",
            sidebar
              ? "bottom-[calc(100%+0.5rem)] left-0 max-h-[calc(100dvh-5rem)]"
              : "top-[calc(100%+0.5rem)] right-0 max-h-[calc(100dvh-10.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]",
          )}
        >
          <p className="truncate px-3 pt-2 pb-1 text-xs font-medium text-muted">{name}</p>
          {LINKS.filter((link) => !(sidebar && link.sidebar)).map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setOpen(false)} className="menu-item">
              {link.label}
            </Link>
          ))}
          <div className="menu-line" />
          <ThemeToggle variant="row" />
          <SignOutForm>
            <button type="submit" className="menu-item">Sign Out</button>
          </SignOutForm>
        </div>
      ) : null}
    </div>
  );
}
