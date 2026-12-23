"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import {
  moveMonthlyFavorite,
  removeMonthlyFavorite,
  setMonthlyFavorite,
  swapMonthlyFavoritePosition,
} from "@/app/actions/monthlyFavorites";
import { CoverImage } from "@/components/CoverImage";
import { IconEllipsis, IconPlus } from "@/components/icons";
import { PopupMenu } from "@/components/ui/PopupMenu";
import { SearchField } from "@/components/ui/SearchField";
import { lostConnection } from "@/lib/lostConnection";
import type { MonthlyFavorite } from "@/lib/monthlyFavorites";

type Suggestion = {
  id: number;
  title: string;
  artist: string;
  album: string | null;
  coverUrl: string | null;
};

type Search = { query: string; results: Suggestion[] };

const SLOTS = [1, 2, 3, 4, 5];

type Action =
  | { type: "swap"; a: number; b: number }
  | { type: "relocate"; id: string; target: number }
  | { type: "remove"; id: string }
  | { type: "add"; position: number; pick: MonthlyFavorite };

function reducer(state: MonthlyFavorite[], action: Action): MonthlyFavorite[] {
  switch (action.type) {
    case "swap":
      return state.map((p) => {
        if (p.position === action.a) return { ...p, position: action.b };
        if (p.position === action.b) return { ...p, position: action.a };
        return p;
      });
    case "relocate":
      return state.map((p) =>
        p.id === action.id ? { ...p, position: action.target } : p,
      );
    case "remove":
      return state.filter((p) => p.id !== action.id);
    case "add":
      return [
        ...state.filter((p) => p.position !== action.position),
        action.pick,
      ];
  }
}

export function MonthlyFavoritesPicker({
  month,
  picks,
}: {
  month: string;
  picks: MonthlyFavorite[];
}) {
  const [optimisticPicks, applyOptimistic] = useOptimistic(picks, reducer);
  const [, startTransition] = useTransition();
  const byPosition = new Map(optimisticPicks.map((p) => [p.position, p]));
  const [status, setStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** A search whose song wasn't added, to open again as it was. */
  const [again, setAgain] = useState<(Search & { position: number; key: number }) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  /** The slot whose button takes the focus once the change has drawn. */
  const focusSlot = useRef<number | null>(null);

  // The menu closes with its buttons, so keyboard focus follows the song, or stays on the emptied slot.
  useEffect(() => {
    if (focusSlot.current == null) return;
    const row = root.current?.children[focusSlot.current - 1];
    focusSlot.current = null;
    (row?.matches("button") ? (row as HTMLElement) : row?.querySelector<HTMLElement>("button"))?.focus();
  }, [optimisticPicks]);

  function fail(message: string) {
    setStatus("");
    setError(message);
  }

  function move(pick: MonthlyFavorite, dir: 1 | -1) {
    const target = pick.position + dir;
    if (target < 1 || target > 5) return;
    const other = byPosition.get(target);
    focusSlot.current = target;
    setError(null);
    setStatus(`${pick.title}: moved to number ${target}`);

    startTransition(async () => {
      const problem = lostConnection(`${pick.title} wasn’t moved.`);
      let failed;
      if (other) {
        applyOptimistic({ type: "swap", a: pick.position, b: target });
        const fd = new FormData();
        fd.set("month", month);
        fd.set("row_a_id", pick.id);
        fd.set("row_b_id", other.id);
        fd.set("position", String(pick.position));
        fd.set("target", String(target));
        fd.set("title", pick.title);
        fd.set("artist", pick.artist);
        fd.set("cover_url", pick.cover_url ?? "");
        fd.set("external_id", pick.external_id ?? "");
        failed = await swapMonthlyFavoritePosition(fd).catch(problem);
      } else {
        applyOptimistic({ type: "relocate", id: pick.id, target });
        const fd = new FormData();
        fd.set("id", pick.id);
        fd.set("month", month);
        fd.set("target", String(target));
        failed = await moveMonthlyFavorite(fd).catch(problem);
      }
      if (failed) fail(failed.error);
    });
  }

  function remove(pick: MonthlyFavorite) {
    focusSlot.current = pick.position;
    setError(null);
    setStatus(`${pick.title}: removed`);
    startTransition(async () => {
      applyOptimistic({ type: "remove", id: pick.id });
      const fd = new FormData();
      fd.set("id", pick.id);
      fd.set("month", month);
      const failed = await removeMonthlyFavorite(fd).catch(lostConnection(`${pick.title} wasn’t removed.`));
      if (failed) fail(failed.error);
    });
  }

  function add(position: number, s: Suggestion, search: Search) {
    focusSlot.current = position;
    setAgain(null);
    setError(null);
    setStatus(`${s.title}: added at number ${position}`);
    startTransition(async () => {
      applyOptimistic({
        type: "add",
        position,
        pick: {
          id: `temp-${s.id}-${Date.now()}`,
          user_id: "",
          month,
          position,
          title: s.title,
          artist: s.artist,
          cover_url: s.coverUrl,
          external_id: String(s.id),
        },
      });
      const fd = new FormData();
      fd.set("month", month);
      fd.set("position", String(position));
      fd.set("title", s.title);
      fd.set("artist", s.artist);
      fd.set("cover_url", s.coverUrl ?? "");
      fd.set("external_id", String(s.id));
      const failed = await setMonthlyFavorite(fd).catch(lostConnection(`${s.title} wasn’t added.`));
      if (!failed) return;
      setAgain({ ...search, position, key: Date.now() });
      fail(failed.error);
    });
  }

  return (
    <>
      <div ref={root} className="list-group overflow-visible [--row-inset:3.25rem]">
        {SLOTS.map((pos) => {
          const pick = byPosition.get(pos);
          return pick ? (
            <FilledSlot
              key={pos}
              pick={pick}
              onMoveUp={() => move(pick, -1)}
              onMoveDown={() => move(pick, 1)}
              onRemove={() => remove(pick)}
            />
          ) : (
            <EmptySlot
              // A new key opens the search afresh, with what was typed.
              key={again?.position === pos ? again.key : pos}
              position={pos}
              start={again?.position === pos ? again : null}
              onPick={(s, search) => add(pos, s, search)}
            />
          );
        })}
      </div>
      {error ? <p role="alert" className="form-foot text-danger">{error}</p> : null}
      <p role="status" className="sr-only">{status}</p>
    </>
  );
}

function FilledSlot({
  pick,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  pick: MonthlyFavorite;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="list-row flex-wrap gap-y-0 pr-2">
      <span className="w-5 shrink-0 text-center text-sm font-semibold text-muted">
        {pick.position}
      </span>
      <CoverImage
        url={pick.cover_url}
        alt=""
        className="h-12 w-12 shrink-0"
      />
      <div className="min-w-24 flex-1">
        <div className="line-clamp-2 font-semibold text-ink">{pick.title}</div>
        <div className="truncate text-sm text-muted">{pick.artist}</div>
      </div>
      <PopupMenu
        label={`Options for ${pick.title}`}
        name={pick.title}
        button={<IconEllipsis size={22} />}
        className="grid size-11 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-ivory aria-expanded:bg-ivory"
      >
        <button type="button" disabled={pick.position === 1} onClick={onMoveUp} className="menu-item">Move Up</button>
        <button type="button" disabled={pick.position === 5} onClick={onMoveDown} className="menu-item">Move Down</button>
        <button type="button" onClick={onRemove} className="menu-item text-danger">Remove</button>
      </PopupMenu>
    </div>
  );
}

function EmptySlot({
  position,
  start,
  onPick,
}: {
  position: number;
  /** A search to open with. */
  start: Search | null;
  onPick: (s: Suggestion, search: Search) => void;
}) {
  const [open, setOpen] = useState(start != null);
  /** Closed with Escape, so the button that opened it takes the focus back. */
  const [escaped, setEscaped] = useState(false);
  const [query, setQuery] = useState(start?.query ?? "");
  const [results, setResults] = useState<Suggestion[]>(start?.results ?? []);
  const [searching, setSearching] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function onChange(v: string) {
    setQuery(v);
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 2) {
      setResults([]);
      return;
    }
    timer.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/songs/search?q=${encodeURIComponent(v)}`);
        const data = await res.json();
        setResults(data.results ?? []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
  }

  function pick(s: Suggestion) {
    onPick(s, { query, results });
    setOpen(false);
    setQuery("");
    setResults([]);
  }

  if (!open) {
    return (
      <button
        type="button"
        autoFocus={escaped}
        onClick={() => {
          setEscaped(false);
          setOpen(true);
        }}
        className="list-row text-accent-ink"
      >
        <span className="w-5 shrink-0 text-center text-sm font-semibold text-muted">
          {position}
        </span>
        <span className="flex size-12 shrink-0 items-center justify-center rounded-thumb bg-ivory">
          <IconPlus size={18} />
        </span>
        <span>Add a Song</span>
      </button>
    );
  }

  return (
    <div className="px-4 py-2">
      <div className="flex items-center gap-3">
        <span className="w-5 shrink-0 text-center text-sm font-semibold text-muted">
          {position}
        </span>
        <SearchField
          wrapperClassName="flex-1"
          autoFocus
          value={query}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder="Search for a song"
          aria-label={`Search for song ${position}`}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            setEscaped(true);
            setOpen(false);
          }}
        />
        {searching && (
          <span className="shrink-0 animate-pulse text-xs text-muted">
            …
          </span>
        )}
      </div>

      {results.length > 0 && (
        <ul className="list-group -mx-4 mt-2 -mb-2 max-h-80 overflow-y-auto! rounded-none">
          {results.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(s)}
                className="list-row"
              >
                <CoverImage
                  url={s.coverUrl}
                  alt=""
                  className="h-10 w-10 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">
                    {s.title}
                  </span>
                  <span className="block truncate text-xs text-muted">
                    {s.artist}
                    {s.album ? `, ${s.album}` : ""}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
