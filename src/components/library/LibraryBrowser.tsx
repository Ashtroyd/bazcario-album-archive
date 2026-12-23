"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import { IconCovers, IconGrid, IconList, IconSearch, IconSliders } from "@/components/icons";
import { LibraryItem } from "@/components/library/LibraryItem";
import {
  browseLibrary, hasStatus, inScope, parseQuery, parseView, SCOPES, sorts, STATUSES, VIEW_COOKIE,
  type LibraryAlbum, type LibraryScope, type LibraryView,
} from "@/lib/library";
import { cn } from "@/lib/utils";

const VIEWS: { value: LibraryView; label: string; Icon: ComponentType<{ size?: number }> }[] = [
  { value: "large", label: "Covers with scores", Icon: IconGrid },
  { value: "covers", label: "Covers only", Icon: IconCovers },
  { value: "list", label: "List", Icon: IconList },
];

const GRID: Record<LibraryView, string> = {
  large: "grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 sm:gap-x-6 sm:gap-y-8 lg:grid-cols-5",
  covers: "grid grid-cols-3 gap-1 sm:grid-cols-5 lg:grid-cols-8",
  list: "divide-y divide-line border-y border-line",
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
  const [filtersOpen, setFiltersOpen] = useState(filters > 0);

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

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-2">
        <div role="group" aria-label="Whose albums" className="flex gap-x-5">
          {SCOPES.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={scope === s.value}
              onClick={() => setParams({ scope: s.value === "mine" ? "" : s.value })}
              className={cn(
                "min-h-11 cursor-pointer decoration-2 underline-offset-[6px]",
                scope === s.value ? "font-bold text-ink underline" : "text-body hover:text-ink hover:underline",
              )}
            >
              {s.label} <span className="font-normal tabular-nums">{albums.filter((a) => inScope(a, s.value)).length}</span>
            </button>
          ))}
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <div role="search" className="relative min-w-0 flex-1 sm:w-64">
            <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Search albums by title or artist"
              placeholder="Title or artist"
              autoComplete="off"
              enterKeyHint="search"
              className="input rounded-full border-line-strong bg-surface pl-10"
            />
          </div>
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="library-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            className={cn("btn min-h-11 shrink-0", filters || filtersOpen ? "bg-ink text-paper" : "btn-outline")}
          >
            <IconSliders size={17} />
            Filter{filters ? ` (${filters})` : ""}
          </button>
        </div>
      </div>

      {filtersOpen ? (
        <div id="library-filters" className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[repeat(3,minmax(0,12rem))_auto]">
          <Choice label="Status" value={status} className="max-sm:col-span-2" onChange={(v) => setParams({ rating: v === "any" ? "" : v })}>
            {statuses.map((s) => <option key={s.value} value={s.value}>{s.label} ({s.count})</option>)}
          </Choice>
          <Choice label="Genre" value={genre} onChange={(v) => setParams({ genre: v })}>
            <option value="">Any</option>
            {[...new Set([...genres, ...(genre ? [genre] : [])])].map((g) => <option key={g}>{g}</option>)}
          </Choice>
          <Choice label="Year" value={year} onChange={(v) => setParams({ year: v })}>
            <option value="">Any</option>
            {[...new Set([...years.map(String), ...(year ? [year] : [])])].map((y) => <option key={y}>{y}</option>)}
          </Choice>
          {filters > 0 ? (
            <button type="button" onClick={() => setParams({ rating: "", genre: "", year: "" })} className="btn btn-ghost min-h-11 justify-self-start">
              Clear filters
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3">
        <Choice label="Sort" hideLabel value={sort} className="w-52 lg:hidden" onChange={(v) => setParams({ sort: v === "recent" ? "" : v })}>
          {sorts(scope).map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Choice>
        <div role="group" aria-label="Sort" className="flex gap-2 max-lg:hidden">
          {sorts(scope).map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={sort === s.value}
              onClick={() => setParams({ sort: s.value === "recent" ? "" : s.value })}
              className={cn("btn min-h-11 font-semibold", sort === s.value ? "bg-ink text-paper" : "bg-ivory text-ink hover:bg-line")}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="View" className="flex shrink-0">
          {VIEWS.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={view === value}
              aria-label={label}
              title={label}
              onClick={() => chooseView(value)}
              className={cn("flex size-11 cursor-pointer items-center justify-center rounded-full max-[359px]:w-9", view === value ? "bg-ivory text-ink" : "text-muted hover:text-ink")}
            >
              <Icon size={20} />
            </button>
          ))}
        </div>
      </div>

      <p role="status" className={narrowed && shown.length > 0 ? "text-sm text-muted" : "sr-only"}>
        {narrowed ? `${shown.length} of ${inTab.length} album${inTab.length === 1 ? "" : "s"}` : ""}
      </p>

      {shown.length > 0 ? (
        <ul className={GRID[view]}>
          {shown.map((album, i) => (
            <li key={album.id} className="min-w-0">
              <LibraryItem album={album} view={view} scope={scope} showSplit={sort === "split"} priority={i < 4} />
            </li>
          ))}
        </ul>
      ) : inTab.length > 0 ? (
        <Empty text="No albums match.">
          <button type="button" onClick={clear} className="btn btn-outline min-h-11">Clear search and filters</button>
        </Empty>
      ) : (
        <NothingYet scope={scope} />
      )}
    </div>
  );
}

function Choice({ label, hideLabel, value, onChange, className, children }: {
  label: string;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("min-w-0", className)}>
      <span className={hideLabel ? "sr-only" : "label"}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="input appearance-auto rounded-full border-line-strong bg-surface max-[359px]:px-2.5">
        {children}
      </select>
    </label>
  );
}

function Empty({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div className="space-y-4 py-16 text-center">
      <p className="text-body">{text}</p>
      {children}
    </div>
  );
}

function NothingYet({ scope }: { scope: LibraryScope }) {
  if (scope === "friends") {
    return (
      <Empty text="None of your friends have scored an album yet.">
        <Link href="/friends" className="btn btn-primary min-h-11">Find friends</Link>
      </Empty>
    );
  }
  if (scope === "all") {
    return (
      <Empty text="No albums here yet.">
        <Link href="/album/new" className="btn btn-primary min-h-11">Add the first album</Link>
      </Empty>
    );
  }
  return (
    <Empty text="You haven’t scored an album yet.">
      <button type="button" onClick={() => setParams({ scope: "all" })} className="btn btn-primary min-h-11">Pick one to score</button>
    </Empty>
  );
}
