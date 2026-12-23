import { CoverImage } from "@/components/CoverImage";
import type { MonthlyFavorite } from "@/lib/monthlyFavorites";

/** Compact read-only cover-strip view of someone's monthly picks. */
export function MonthlyFavoritesCard({ picks }: { picks: MonthlyFavorite[] }) {
  if (picks.length === 0) return null;
  return (
    // Nothing in it takes focus, so the strip does: arrow keys can then slide it.
    <ol tabIndex={0} aria-label="Favourite songs" className="flex gap-3.5 rounded-cover overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
      {picks.map((p) => (
        <li key={p.id} className="w-24 shrink-0">
          <CoverImage url={p.cover_url} alt="" className="aspect-square w-24 rounded-cover" />
          <div className="mt-1.5 truncate text-xs font-semibold text-ink" title={p.title}>
            {p.position}. {p.title}
          </div>
          <div className="truncate text-xs text-muted" title={p.artist}>
            {p.artist}
          </div>
        </li>
      ))}
    </ol>
  );
}
