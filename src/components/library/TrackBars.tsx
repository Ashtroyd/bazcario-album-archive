"use client";

import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { BarReadout } from "@/components/BarReadout";
import { barHeight } from "@/lib/barHeight";
import type { LibraryAlbum } from "@/lib/library";
import { cn } from "@/lib/utils";

/** One bar per track in running order, in the cover's colour. Unscored tracks are stubs, so it also shows progress. */
export function TrackBars({ album, className, height = "h-5" }: { album: Pick<LibraryAlbum, "id" | "tracks" | "hue" | "tint">; className?: string; height?: string }) {
  const router = useRouter();
  const { tracks } = album;
  return (
    <BarReadout
      tracks={tracks}
      onPick={(t) => router.push(`/album/${album.id}#track-${t.id}`)}
      className={cn("track-bars", className)}
      style={{ "--hue": album.hue, "--tint": album.tint } as CSSProperties}
    >
      {(active) => (
        <div aria-hidden="true" className={cn("flex items-end", height, tracks.length > 40 ? "gap-px" : "gap-0.5")}>
          {tracks.map((t, i) => (
            <span
              key={t.id}
              className={cn(
                "min-w-0 flex-1 rounded-[2px] transition-opacity duration-150 motion-reduce:transition-none",
                t.score != null ? "bg-current" : active === i ? "bg-ink" : "bg-(--stub)",
                active != null && active !== i && "opacity-35",
              )}
              style={{ height: `${barHeight(t.score)}%` }}
            />
          ))}
        </div>
      )}
    </BarReadout>
  );
}
