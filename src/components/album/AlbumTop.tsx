import Link from "next/link";
import { albumScore } from "@/components/AlbumScore";
import { artistHref } from "@/lib/artist-link";
import { cn } from "@/lib/utils";

/** Letters get narrower for long titles, and for titles with one very long word. */
function titleLength(title: string) {
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  if (title.length > 44 || longest > 18) return "long";
  return title.length > 17 || longest > 11 ? "medium" : "short";
}

export function AlbumTitle({ album }: { album: { title: string; artist: string; facts: string } }) {
  const href = artistHref(album.artist);
  return (
    <div className="mt-5 w-full min-w-0 text-center md:mt-6" style={{ gridArea: "title" }}>
      <h1 data-length={titleLength(album.title)} className="sleeve-title leading-[1.15] font-bold tracking-[-0.012em] text-balance break-words text-ink">
        {album.title}
      </h1>
      <p className="mt-0.5 text-lg font-medium text-balance break-words text-accent-ink md:text-xl">
        {/* The tap area reaches past the words, so the lines around them stay put. */}
        {href ? (
          <Link href={href} className="relative inline-block max-w-full rounded-thumb after:absolute after:-inset-y-2.5 after:left-1/2 after:w-full after:min-w-11 after:-translate-x-1/2 hover:underline">
            {album.artist}
          </Link>
        ) : album.artist}
      </p>
      {album.facts ? <p className="mt-0.5 text-sm text-muted">{album.facts}</p> : null}
    </div>
  );
}

/** One of the two big numbers: yours, or your friends' average in a quieter colour. */
export function BigScore({ score, who, detail, quiet = false, late = false, area }: {
  score: number;
  who: string;
  detail: string | null;
  quiet?: boolean;
  late?: boolean;
  area?: string;
}) {
  return (
    <p className={cn("score-land text-center", late && "score-land-late")} style={{ gridArea: area }}>
      <span className={cn("sleeve-score block leading-none font-bold tabular-nums", quiet ? "text-muted" : "text-ink")}>{albumScore(score)}</span>
      <span className="mt-1 block text-sm text-muted md:mt-2 md:text-base">
        <span className="font-semibold text-ink">{who}</span>
        {detail ? <>, {detail}</> : null}
      </span>
    </p>
  );
}
