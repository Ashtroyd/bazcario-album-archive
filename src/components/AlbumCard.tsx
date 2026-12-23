import Link from "next/link";
import { COVER_SIZES, CoverImage } from "@/components/CoverImage";
import { ScoreStack } from "@/components/ScoreBadge";
import type { Album } from "@/lib/types";

export type AlbumCardRating =
  | { kind: "self"; score: number | null }
  | {
      kind: "friend";
      score: number | null;
      name: string | null;
      avatarUrl: string | null;
      additionalCount?: number;
    }
  | { kind: "unrated" };

/** Whose score it is. */
function whose(rating: AlbumCardRating): string {
  if (rating.kind === "unrated") return "Not rated by you";
  if (rating.kind === "self") return rating.score == null ? "Your rating in progress" : "Your score";
  const others = rating.additionalCount ?? 0;
  const name = rating.name?.trim() || "A friend";
  return `${rating.score == null ? `${name} started rating` : `Rated by ${name}`}${others > 0 ? ` and ${others} more` : ""}`;
}

export function AlbumCard({
  album,
  rating,
}: {
  album: Album;
  rating: AlbumCardRating;
}) {
  const facts = [album.release_year, album.genre].filter(Boolean).join(", ");
  return (
    <Link href={`/album/${album.id}`} className="group block min-w-0 rounded-cover">
      <CoverImage sizes={COVER_SIZES.grid}
        url={album.cover_image_url}
        alt=""
        className="aspect-square w-full outline-[0.5px] -outline-offset-[0.5px] outline-ink/10 transition-opacity group-hover:opacity-90 lg:shadow-[0_4px_16px_rgb(0_0_0/0.14)]"
      />
      <span className="flex gap-2 pt-2.5">
        <span className="min-w-0 flex-1">
          <span className="album-name block truncate text-base leading-5 lg:text-sm" title={album.title}>{album.title}</span>
          <span className="block truncate text-sm text-muted lg:text-xs" title={album.artist}>{album.artist}</span>
        </span>
        {rating.kind !== "unrated" ? <ScoreStack score={rating.score} /> : null}
      </span>
      {facts ? <span className="block truncate text-xs text-muted">{facts}</span> : null}
      <span className="block truncate text-xs text-muted">{whose(rating)}</span>
    </Link>
  );
}
