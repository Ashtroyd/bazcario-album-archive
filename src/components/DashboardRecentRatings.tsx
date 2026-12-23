import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { albumScore } from "@/components/AlbumScore";
import { ScoreStack } from "@/components/ScoreBadge";
import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";

export type DashboardRecentItem = {
  id: string;
  kind: "Album" | "Song";
  href: string;
  title: string;
  artist: string;
  coverUrl: string | null;
  score: number | null;
  /** "5 of 12" while an album is still being scored. */
  progress: string | null;
  updatedAt: string;
};

/** Slides sideways on phones and tablets; one row of four beside the friends column on computers. */
export function DashboardRecentRatings({ items }: { items: DashboardRecentItem[] }) {
  return (
    <ul className="bleed flex snap-x scroll-px-(--gutter) gap-3.5 overflow-x-auto py-1 [scrollbar-width:none] lg:m-0 lg:grid lg:grid-cols-4 lg:gap-[1.375rem] lg:overflow-visible lg:p-0">
      {items.map((item, index) => {
        const score = item.score == null ? null : item.kind === "Song" ? trackScore(item.score) : albumScore(item.score);
        return (
          <li key={`${item.kind}-${item.id}`} className={cn("list-in w-37 shrink-0 snap-start lg:w-auto", index > 3 && "lg:hidden")} style={{ animationDelay: `${index * 45}ms` }}>
            <Link
              href={item.href}
              aria-label={[`${item.kind}: ${item.title} by ${item.artist}`, score && `score ${score}`, item.progress && `${item.progress} tracks scored`].filter(Boolean).join(", ")}
              className="group block min-w-0 rounded-cover"
            >
              <CoverImage
                sizes={COVER_SIZES.tile}
                url={item.coverUrl}
                alt=""
                className="aspect-square w-full outline-[0.5px] -outline-offset-[0.5px] outline-ink/10 transition-opacity group-hover:opacity-90 lg:shadow-[0_4px_16px_rgb(0_0_0/0.14)]"
              />
              <span className="mt-2 flex justify-between gap-2">
                <span className="album-name min-w-0 truncate text-sm leading-[1.4]" title={item.title}>{item.title}</span>
                <ScoreStack score={item.score} exact={item.kind === "Song"} settled={!item.progress} />
              </span>
              <span className="flex justify-between gap-2 text-xs text-muted">
                <span className="min-w-0 truncate">{item.kind === "Song" ? `Song, ${item.artist}` : item.artist}</span>
                {item.progress ? <span className="shrink-0 tabular-nums">{item.progress}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
