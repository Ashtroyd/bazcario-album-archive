"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  formatMonthLabel,
  getMonthlyFavorites,
  monthKey,
  monthParam,
  type MonthlyFavorite,
} from "@/lib/monthlyFavorites";
import { MonthlyFavoritesCard } from "@/components/MonthlyFavoritesCard";

/** The signed-in user's monthly favourite picks, browsable month by month. */
export function MonthlyFavoritesMonthSection({ userId }: { userId: string }) {
  const currentParam = monthParam(monthKey());
  const [param, setParam] = useState(currentParam);
  const [picks, setPicks] = useState<MonthlyFavorite[] | null>(null);

  useEffect(() => {
    let alive = true;
    // Clear stale picks immediately when the month changes, before the new
    // fetch resolves, so we don't briefly show the previous month's picks.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPicks(null);
    const supabase = createClient();
    getMonthlyFavorites(supabase, userId, `${param}-01`).then(
      (p) => alive && setPicks(p),
    );
    return () => {
      alive = false;
    };
  }, [userId, param]);

  return (
    <section aria-labelledby="monthly-picks">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="monthly-picks" className="section-title">Monthly Favourites</h2>
        <Link href={param === currentParam ? "/favourites" : `/favourites/${param}`} className="see-all">Edit</Link>
      </div>
      <div className="list-group">
        <div className="list-row justify-between">
          <label htmlFor="monthly-picks-month">Month</label>
          <input
            id="monthly-picks-month"
            type="month"
            value={param}
            min="2000-01"
            max={currentParam}
            // Clearing the field gives an empty month; keep the last real one.
            onChange={(e) => e.target.value && setParam(e.target.value)}
            className="input w-auto min-w-0 font-medium"
          />
        </div>
        <div className="min-h-[7.5rem] p-4">
          {picks == null ? null : picks.length === 0 ? (
            <p className="text-sm text-muted">No songs picked for {formatMonthLabel(`${param}-01`)}.</p>
          ) : (
            <MonthlyFavoritesCard picks={picks} />
          )}
        </div>
      </div>
    </section>
  );
}
