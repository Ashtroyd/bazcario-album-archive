"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AccountMenu } from "@/components/AccountMenu";
import { IconFilter, IconPlus, IconSearch, IconX } from "@/components/icons";
import { LibraryItem } from "@/components/library/LibraryItem";
import { LibraryOptions, SortOptions } from "@/components/library/LibraryOptions";
import { LibraryModeSwitch } from "@/components/LibraryModeSwitch";
import {
  browseLibrary, hasStatus, inScope, parseQuery, parseView, SCOPES, STATUSES, VIEW_COOKIE,
  type LibraryAlbum, type LibraryScope, type LibraryView,
} from "@/lib/library";
import { PageBar } from "@/components/ui/PageBar";
import { cn } from "@/lib/utils";

const GRID: Record<LibraryView, string> = {
  large: "grid grid-cols-2 gap-x-4 gap-y-[1.375rem] sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] lg:gap-x-[1.375rem] lg:gap-y-[1.875rem]",
  covers: "grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] lg:gap-3",
  list: "list-group [--row-inset:4.75rem]",
};

/** Change the address without asking the server for the page again: every album is already here. */
function setParams(changes: Record<string, string>) {
  const params = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, value);
    else params.delete(key);
  }
  window.history.replaceState(null, "", params.size ? `?${params}` : window.location.pathname);
}

function savedView(fallback: LibraryView): LibraryView {
  // Coming back from an album can reuse a page drawn before the view was changed.
  if (typeof document === "undefined") return fallback;
  const saved = document.cookie.split("; ").find((c) => c.startsWith(`${VIEW_COOKIE}=`));
  return saved ? parseView(saved.split("=")[1]) : fallback;
}

function saveView(view: LibraryView) {
  document.cookie = `${VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
}

export function LibraryBrowser({ albums, initialView }: { albums: LibraryAlbum[]; initialView: LibraryView }) {
  const query = parseQuery(useSearchParams());
  const { scope, sort, status, genre, year } = query;
  const [view, setView] = useState(() => savedView(initialView));

  // Typing filters at once; the address catches up when you pause.
  const [text, setText] = useState(query.q);
  const [addressText, setAddressText] = useState(query.q);
  if (query.q !== addressText) {
    setAddressText(query.q);
    setText(query.q);
  }
  useEffect(() => {
    if (text === addressText) return;
    const timer = setTimeout(() => setParams({ q: text }), 400);
    return () => clearTimeout(timer);
  }, [text, addressText]);

  const filters = Number(status !== "any") + Number(Boolean(genre)) + Number(Boolean(year));
  // The button that opened the options, which is also where they go back to.
  const [optionsFrom, setOptionsFrom] = useState<HTMLElement | null>(null);
  const [searching, setSearching] = useState(false);
  const searchButton = useRef<HTMLButtonElement>(null);
  const searchShown = searching || text !== "";

  const inTab = useMemo(() => albums.filter((a) => inScope(a, scope)), [albums, scope]);
  const shown = useMemo(
    () => browseLibrary(albums, { scope, sort, status, genre, year, q: text }),
    [albums, scope, sort, status, genre, year, text],
  );
  const genres = [...new Set(inTab.flatMap((a) => a.genre ?? []))].sort();
  const years = [...new Set(inTab.flatMap((a) => a.year ?? []))].sort((a, b) => b - a);
  const statuses = STATUSES
    .map((s) => ({ ...s, count: inTab.filter((a) => hasStatus(a, s.value)).length }))
    .filter((s) => s.count > 0 || s.value === status || s.value === "any");
  const narrowed = filters > 0 || text.trim() !== "";
  const clear = () => {
    setText("");
    setParams({ q: "", rating: "", genre: "", year: "" });
  };
  const chooseView = (next: LibraryView) => {
    setView(next);
    saveView(next);
  };

  const closeSearch = () => {
    setText("");
    setSearching(false);
    searchButton.current?.focus();
  };
  const chips = [
    status !== "any" && { key: "rating", label: STATUSES.find((s) => s.value === status)!.label },
    genre && { key: "genre", label: genre },
    year && { key: "year", label: year },
  ].filter((c) => !!c);

  const search = (extra: { className?: string; autoFocus?: boolean }) => (
    <div role="search" className={cn("relative min-w-0", extra.className)}>
      <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault();
          if (extra.autoFocus) closeSearch();
          else setText("");
        }}
        autoFocus={extra.autoFocus}
        aria-label="Search albums by title or artist"
        placeholder="Title or artist"
        autoComplete="off"
        enterKeyHint="search"
        className="input pl-10 dense:h-9 dense:min-h-9 dense:py-0"
      />
    </div>
  );
  const filterButton = {
    type: "button",
    "aria-label": `Sort, filter and view${filters ? `, ${filters} filter${filters === 1 ? "" : "s"} on` : ""}`,
    "aria-haspopup": "dialog",
    "aria-expanded": optionsFrom != null,
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => setOptionsFrom(e.currentTarget),
  } as const;

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageBar
        title="Library"
        className="lg:hidden"
        buttons={
          <>
            <button
              ref={searchButton}
              type="button"
              aria-label="Search"
              aria-expanded={searchShown}
              onClick={() => {
                if (searchShown) return closeSearch();
                setSearching(true);
                // The field is under the title, which may have scrolled away.
                window.scrollTo({ top: 0 });
              }}
              className="btn-round"
            >
              <IconSearch size={21} />
            </button>
            <button {...filterButton} className={cn("btn-round", filters > 0 && "text-accent-ink")}>
              <IconFilter size={21} />
            </button>
            <AccountMenu />
          </>
        }
      />
      {/* Phones: title, then where you are, then whose. Computers: one toolbar that stays at the top,
          on two lines below 1280px. */}
      <header data-page-header className="library-bar flex flex-wrap items-center gap-x-2.5 gap-y-3.5 lg:gap-x-3 lg:gap-y-2.5">
        {/* Named as in the tab bar, or as in the sidebar. */}
        <h1 className="page-title w-full lg:mr-auto lg:text-2xl lg:max-xl:w-[calc(100%-10rem)] xl:w-auto" style={{ "--buttons": 3 } as CSSProperties}>
          <span className="lg:hidden">Library</span>
          <span className="max-lg:hidden">Albums</span>
        </h1>

        <LibraryModeSwitch active="albums" />

        {searchShown ? (
          <div className="flex w-full items-center gap-1 lg:hidden">
            {search({ className: "flex-1", autoFocus: searching })}
            <button type="button" onClick={closeSearch} className="btn btn-ghost px-3">Cancel</button>
          </div>
        ) : null}

        <div role="group" aria-label="Whose albums" className="segmented w-full [&>*]:flex-auto max-lg:[&>*]:px-2 sm:max-lg:max-w-md lg:w-auto lg:max-xl:order-2">
          {SCOPES.map((s) => (
            <button key={s.value} type="button" aria-pressed={scope === s.value} onClick={() => setParams({ scope: s.value === "mine" ? "" : s.value })} className="gap-1.5">
              {s.label} <span className="font-normal tabular-nums opacity-80">{albums.filter((a) => inScope(a, s.value)).length}</span>
            </button>
          ))}
        </div>

        <div className="hidden min-w-0 items-center gap-3 lg:max-xl:contents xl:flex">
          <div className="glass relative rounded-full lg:max-xl:order-2">
            <select
              aria-label="Sort"
              value={sort}
              onChange={(e) => setParams({ sort: e.target.value === "recent" ? "" : e.target.value })}
              className="block cursor-pointer rounded-full bg-transparent pr-9 pl-4 text-[0.8125rem] font-semibold text-ink dense:h-9"
            >
              <SortOptions scope={scope} />
            </select>
          </div>
          <button {...filterButton} title="Filter and view" className={cn("btn-round lg:max-xl:order-2", filters > 0 && "text-accent-ink")}>
            <IconFilter size={18} />
          </button>
          {search({ className: "lg:max-xl:order-2 lg:max-xl:flex-1 xl:w-44" })}
          <Link href="/album/new" className="btn btn-primary lg:max-xl:order-1">
            <IconPlus size={16} />
            Add Album
          </Link>
        </div>
      </header>

      {optionsFrom ? (
        <LibraryOptions
          button={optionsFrom}
          onClose={() => setOptionsFrom(null)}
          query={query}
          view={view}
          statuses={statuses}
          genres={[...new Set([...genres, ...(genre ? [genre] : [])])]}
          years={[...new Set([...years.map(String), ...(year ? [year] : [])])]}
          shown={shown.length}
          onChange={setParams}
          onView={chooseView}
        />
      ) : null}

      <div className={narrowed && shown.length > 0 ? "flex flex-wrap items-center gap-2" : "sr-only"}>
        <p role="status" className="mr-1 text-sm text-muted">
          {narrowed ? `${shown.length} of ${inTab.length} album${inTab.length === 1 ? "" : "s"}` : ""}
        </p>
        {shown.length > 0 && chips.map((c) => (
          <button key={c.key} type="button" onClick={() => setParams({ [c.key]: "" })} aria-label={`Remove filter: ${c.label}`} className="pill gap-1 pr-3 dense:pr-2.5">
            {c.label}
            <IconX size={15} className="text-muted" />
          </button>
        ))}
      </div>

      {shown.length > 0 ? (
        <ul className={GRID[view]}>
          {shown.map((album, i) => (
            <li key={album.id} className="min-w-0">
              <LibraryItem album={album} view={view} scope={scope} showSplit={sort === "split"} priority={i < 4} />
            </li>
          ))}
        </ul>
      ) : inTab.length > 0 ? (
        <Empty text="No albums match">
          <button type="button" onClick={clear} className="btn btn-outline">Clear Search and Filters</button>
        </Empty>
      ) : (
        <NothingYet scope={scope} />
      )}
    </div>
  );
}

function Empty({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="space-y-4 py-16 text-center">
      <p className="section-title text-balance">{text}</p>
      {children}
    </div>
  );
}

function NothingYet({ scope }: { scope: LibraryScope }) {
  if (scope === "friends") {
    return (
      <Empty text="None of your friends have scored an album yet">
        <Link href="/friends" className="btn btn-outline">Find Friends</Link>
      </Empty>
    );
  }
  if (scope === "all") {
    return (
      <Empty text="No albums here yet">
        <Link href="/album/new" className="btn btn-outline">Add the First Album</Link>
      </Empty>
    );
  }
  return (
    <Empty text="You haven’t scored an album yet">
      <button type="button" onClick={() => setParams({ scope: "all" })} className="btn btn-outline">Pick One to Score</button>
    </Empty>
  );
}
