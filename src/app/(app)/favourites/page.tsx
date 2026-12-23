import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { IconChevronRight } from "@/components/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { MonthlyFavoritesPicker } from "@/components/MonthlyFavoritesPicker";
import { MonthlyFavoritesMonthChooser } from "@/components/MonthlyFavoritesMonthChooser";
import {
  formatMonthLabel,
  getMonthlyFavorites,
  listMonthsWithPicks,
  monthKey,
  monthParam,
} from "@/lib/monthlyFavorites";

export const metadata: Metadata = { title: "Monthly Favourites" };

export default async function FavouritesPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const currentMonth = monthKey();
  const [picks, months] = await Promise.all([
    getMonthlyFavorites(supabase, user.id, currentMonth),
    listMonthsWithPicks(supabase, user.id),
  ]);
  const pastMonths = months.filter((m) => m !== currentMonth);

  return (
    <div className="mx-auto max-w-2xl lg:mx-0 space-y-6">
      <PageHeader phoneBack="/" title="Monthly Favourites" subtitle="Up to 5 songs a month. Friends can see your list." />

      <MonthlyFavoritesMonthChooser
        key={currentMonth}
        month={currentMonth}
        currentMonth={currentMonth}
      />

      <section>
        <h2 className="sr-only">{formatMonthLabel(currentMonth)} picks</h2>
        <MonthlyFavoritesPicker
          key={currentMonth}
          month={currentMonth}
          picks={picks}
        />
      </section>

      {pastMonths.length > 0 && (
        <section>
          <h2 className="mb-3 section-title">Past Months</h2>
          <ul className="list-group">
            {pastMonths.map((m) => (
              <li key={m}>
                <Link
                  href={`/favourites/${monthParam(m)}`}
                  className="list-row justify-between"
                >
                  {formatMonthLabel(m)}
                  <IconChevronRight size={16} className="shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
