"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatMonthLabel, monthParam } from "@/lib/monthlyFavorites";

/** Another month is another page, so the field is rebuilt. This remembers to give focus back. */
let returnFocus = false;

export function MonthlyFavoritesMonthChooser({
  month,
  currentMonth,
}: {
  month: string;
  currentMonth: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const selectedParam = monthParam(month);
  const currentParam = monthParam(currentMonth);
  const [value, setValue] = useState(selectedParam);
  const field = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    if (returnFocus) field.current?.focus({ preventScroll: true });
    returnFocus = false;
    return () => { if (timer.current) window.clearTimeout(timer.current); };
  }, []);

  function open(next: string) {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    // A half-typed year ("0002") is a real date to the browser, but not to us.
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(next) || next > currentParam || next === selectedParam) return;
    returnFocus = document.activeElement === field.current;
    startTransition(() => {
      router.push(next === currentParam ? "/favourites" : `/favourites/${next}`, { scroll: false });
    });
  }

  /** Arrow keys and typing change the month one step at a time, so wait for the last one. */
  function change(next: string) {
    setValue(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => open(next), 700);
  }

  return (
    <div>
      <div className="list-group">
        <div className="list-row justify-between">
          <label className="shrink-0" htmlFor="favourites-month">Month</label>
          <input
            ref={field}
            id="favourites-month"
            type="month"
            value={value}
            min="2000-01"
            max={currentParam}
            aria-describedby="favourites-month-status"
            onChange={(event) => change(event.target.value)}
            onBlur={() => { if (timer.current) open(value); }}
            onKeyDown={(event) => event.key === "Enter" && open(value)}
            className="input w-auto min-w-0 font-medium"
          />
        </div>
      </div>
      <p id="favourites-month-status" className="mt-2 px-4 text-xs text-muted" aria-live="polite">
        {isPending ? `Opening ${formatMonthLabel(`${value}-01`)}…` : `Songs save to ${formatMonthLabel(month)}. Each month keeps its own list.`}
      </p>
    </div>
  );
}
