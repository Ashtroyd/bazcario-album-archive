import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { formatScore } from "@/lib/utils";

export type DashboardRecentItem = {
  id: string;
  kind: "Album" | "Song";
  href: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  score: number | null;
  updatedAt: string;
};

export function DashboardRecentRatings({ items }: { items: DashboardRecentItem[] }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4 sm:gap-5">
      {items.map((item, index) => (
        <Link
          key={`${item.kind}-${item.id}`}
          href={item.href}
          aria-label={`${item.kind}: ${item.title} by ${item.artist}${item.score == null ? "" : `, score ${formatScore(item.score)}`}`}
          className="list-in group min-w-0"
          style={{ animationDelay: `${index * 45}ms` }}
        >
          <div className="relative overflow-hidden bg-ivory">
            <CoverImage sizes={COVER_SIZES.grid}
              url={item.coverUrl}
              alt=""
              className="aspect-square w-full transition-transform duration-500 group-hover:scale-[1.035] motion-reduce:transform-none"
            />
            <span className="absolute top-2 left-2 bg-black/55 px-2 py-1 text-[11px] font-medium text-white capitalize backdrop-blur-md">
              {item.kind}
            </span>
            {item.score != null ? (
              <span className="absolute right-2 bottom-2 bg-paper/90 px-2.5 py-1 font-serif text-lg leading-none font-extrabold tabular-nums text-ink shadow-sm backdrop-blur-md">
                {formatScore(item.score)}
              </span>
            ) : null}
          </div>
          <p className="mt-2 album-name truncate text-sm">{item.title}</p>
          <p className="truncate text-xs text-muted">{item.artist}</p>
        </Link>
      ))}
    </div>
  );
}
