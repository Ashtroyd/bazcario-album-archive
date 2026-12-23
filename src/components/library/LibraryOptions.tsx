"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { IconCovers, IconGrid, IconList } from "@/components/icons";
import { sorts, type LibraryQuery, type LibraryScope, type LibrarySort, type LibraryStatus, type LibraryView } from "@/lib/library";
import { cn } from "@/lib/utils";

const VIEWS = [
  { value: "large", label: "Covers and scores", short: "Scores", Icon: IconGrid },
  { value: "covers", label: "Covers only", short: "Covers", Icon: IconCovers },
  { value: "list", label: "List", short: "List", Icon: IconList },
] as const;

/** What the round button opens on phones, and the button beside the sort menu on computers. */
export type OptionsProps = {
  query: LibraryQuery;
  view: LibraryView;
  statuses: { value: LibraryStatus; label: string; count: number }[];
  genres: string[];
  years: string[];
  shown: number;
  onChange: (changes: Record<string, string>) => void;
  onView: (view: LibraryView) => void;
};

/**
 * Sort, filters and view: a sheet from the bottom on phones and tablets, a panel
 * under its button on computers. A native dialog, so the page behind is out of
 * reach, Escape closes it and focus goes back to the button.
 */
export function LibraryOptions({ button, onClose, ...props }: OptionsProps & { button: HTMLElement; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [place] = useState(() => {
    const box = button.getBoundingClientRect();
    return { "--top": `${box.bottom + 8}px`, "--right": `${document.documentElement.clientWidth - box.right}px` } as CSSProperties;
  });

  useEffect(() => {
    const box = dialog.current!;
    if (!box.open) box.showModal();
    // The panel is placed by its button, so a new window size would leave it behind.
    const close = () => box.close();
    window.addEventListener("resize", close);
    const root = document.documentElement;
    const { overflow } = root.style;
    root.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", close);
      root.style.overflow = overflow;
    };
  }, []);

  const { query, view, statuses, genres, years, shown, onChange, onView } = props;
  const filtered = query.status !== "any" || query.genre !== "" || query.year !== "";

  return (
    <dialog
      ref={dialog}
      aria-labelledby="library-options"
      onClose={onClose}
      // Only a press on the backdrop lands on the dialog itself.
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      style={place}
      className={cn(
        "sheet mx-auto mt-auto mb-2 max-h-[85dvh] w-[calc(100%-1rem)] max-w-md overflow-y-auto overscroll-contain text-ink",
        "backdrop:bg-black/25 transition duration-200 motion-reduce:transition-none starting:translate-y-8 starting:opacity-0",
        "lg:top-(--top) lg:right-(--right) lg:m-0 lg:ml-auto lg:w-80 lg:rounded-card lg:backdrop:bg-transparent lg:starting:-translate-y-1",
        "lg:shadow-[0_0_0_0.5px_var(--line),0_12px_40px_rgb(0_0_0/0.22)]",
      )}
    >
      <div className="space-y-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <button
            type="button"
            disabled={!filtered}
            onClick={() => onChange({ rating: "", genre: "", year: "" })}
            className="btn btn-ghost justify-self-start px-2 disabled:invisible"
          >
            Clear
          </button>
          <h2 id="library-options" className="card-title">Sort and Filter</h2>
          <button type="button" onClick={() => dialog.current?.close()} className="btn btn-ghost justify-self-end px-2">Done</button>
        </div>

        <div role="group" aria-label="View" className="segmented">
          {VIEWS.map(({ value, label, short, Icon }) => (
            <button key={value} type="button" aria-pressed={view === value} aria-label={label} title={label} onClick={() => onView(value)} className="gap-1.5">
              <Icon size={17} />
              {short}
            </button>
          ))}
        </div>

        <div className="list-group bg-ivory">
          <Choice label="Sort" value={query.sort} onChange={(v) => onChange({ sort: v === "recent" ? "" : v })}>
            <SortOptions scope={query.scope} />
          </Choice>
        </div>

        <div className="list-group bg-ivory">
          <Choice label="Status" value={query.status} onChange={(v) => onChange({ rating: v === "any" ? "" : v })}>
            {statuses.map((s) => <option key={s.value} value={s.value}>{s.label} ({s.count})</option>)}
          </Choice>
          <Choice label="Genre" value={query.genre} onChange={(v) => onChange({ genre: v })}>
            <option value="">Any</option>
            {genres.map((g) => <option key={g}>{g}</option>)}
          </Choice>
          <Choice label="Year" value={query.year} onChange={(v) => onChange({ year: v })}>
            <option value="">Any</option>
            {years.map((y) => <option key={y}>{y}</option>)}
          </Choice>
        </div>

        <p role="status" className="text-center text-xs text-muted">{shown} album{shown === 1 ? "" : "s"}</p>
      </div>
    </dialog>
  );
}

export function SortOptions({ scope }: { scope: LibraryScope }) {
  return sorts(scope).map((s: { value: LibrarySort; label: string }) => <option key={s.value} value={s.value}>{s.label}</option>);
}

/** One row: the name on the left, the device's own picker on the right. */
function Choice({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <label className="list-row min-h-[3.25rem] cursor-pointer py-0 pr-0 has-[:focus-visible]:bg-ivory">
      <span className="shrink-0 text-base lg:text-sm">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="ml-auto min-w-0 cursor-pointer rounded-full bg-transparent pr-9 pl-3 text-right text-muted [text-align-last:right] -outline-offset-4! lg:text-sm"
      >
        {children}
      </select>
    </label>
  );
}
