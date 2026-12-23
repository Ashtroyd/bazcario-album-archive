"use client";

import type { CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { BarReadout } from "@/components/BarReadout";
import type { LibraryAlbum } from "@/lib/library";
import { cn } from "@/lib/utils";

const bar = (i: number, height: number) => `M${i * 10 + 0.7} ${100 - height}h8.6v${height}h-8.6z`;
const heightOf = (score: number | null) => (score == null ? 7 : Math.max(7, score * 10));

/** One bar per track in running order, in the cover's colour. Unscored tracks are stubs, so it also shows progress. */
export function TrackBars({ album, className }: { album: LibraryAlbum; className?: string }) {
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
        <svg viewBox={`0 0 ${tracks.length * 10} 100`} preserveAspectRatio="none" aria-hidden="true" className="block h-7 w-full overflow-visible">
          <g className={cn("transition-opacity duration-150 motion-reduce:transition-none", active != null && "opacity-35")}>
            <path className="fill-line-strong" d={tracks.map((t, i) => (t.score == null ? bar(i, heightOf(null)) : "")).join("")} />
            <path fill="currentColor" d={tracks.map((t, i) => (t.score == null ? "" : bar(i, heightOf(t.score)))).join("")} />
          </g>
          {active != null ? <path className={tracks[active].score == null ? "fill-ink" : undefined} fill="currentColor" d={bar(active, heightOf(tracks[active].score))} /> : null}
        </svg>
      )}
    </BarReadout>
  );
}
