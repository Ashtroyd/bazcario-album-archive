import type { Metadata } from "next";
import { monthTitle, titled } from "@/lib/page-metadata";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/PageHeader";
import { MonthlyFavoritesPicker } from "@/components/MonthlyFavoritesPicker";
import { MonthlyFavoritesMonthChooser } from "@/components/MonthlyFavoritesMonthChooser";
import {
  formatMonthLabel,
  getMonthlyFavorites,
  isEditableMonthKey,
  monthKey,
  monthParamToKey,
} from "@/lib/monthlyFavorites";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ month: string }>;
}): Promise<Metadata> {
  const { month } = await params;
  const label = monthTitle(month);
  return titled(label ? `${label} favourites` : "Monthly Favourites");
}

export default async function FavouritesMonthPage({
  params,
}: {
  params: Promise<{ month: string }>;
}) {
  const { month: monthParamValue } = await params;
  const month = monthParamToKey(monthParamValue);
  if (!month || !isEditableMonthKey(month)) notFound();

  const user = await requireUser();
  const supabase = await createClient();
  const picks = await getMonthlyFavorites(supabase, user.id, month);

  return (
    <div className="mx-auto max-w-2xl lg:mx-0 space-y-6">
      <PageHeader title={formatMonthLabel(month)} subtitle="Up to 5 favourite songs. Friends can see your list." back={{ href: "/favourites", label: "Monthly Favourites" }} />

      <MonthlyFavoritesMonthChooser
        key={month}
        month={month}
        currentMonth={monthKey()}
      />

      <section>
        <h2 className="sr-only">{formatMonthLabel(month)} picks</h2>
        <MonthlyFavoritesPicker key={month} month={month} picks={picks} />
      </section>
    </div>
  );
}
