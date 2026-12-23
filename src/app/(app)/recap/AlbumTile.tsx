import { CoverImage } from "@/components/CoverImage";
import Link from "next/link";
import { AlbumScore } from "@/components/AlbumScore";
import { cn } from "@/lib/utils";

/** A cover with its score, as in the library. `large` is the number one album. */
export function AlbumTile({ id, title, artist, cover, score, sizes, large = false }: { id: string; title: string; artist: string; cover: string | null; score: number; sizes: string; large?: boolean }) {
  return (
    <Link href={`/album/${id}`} className="group block">
      <CoverImage sizes={sizes} url={cover} alt="" className={cn("aspect-square w-full", large ? "rounded-[1.25rem]" : "rounded-cover")} />
      <div className={cn("flex items-start justify-between gap-2", large ? "mt-3" : "mt-2")}>
        <div className="min-w-0">
          <h3 className={cn("truncate album-name group-hover:underline", large ? "text-2xl" : "text-sm")} title={title}>{title}</h3>
          <p className={cn("truncate text-muted", large ? "text-base" : "text-xs")}>{artist}</p>
        </div>
        <AlbumScore tier score={score} className={large ? "text-3xl" : "text-base leading-5"} />
      </div>
    </Link>
  );
}
