"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { albumScore } from "@/components/AlbumScore";
import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";

export type BarTrack = {
  id: string;
  name: string;
  score: number | null;
  /** Friends' average. Null when there is none, or while it is kept back until you score the track. */
  friends: number | null;
};

/**
 * Makes a row of track bars answer: point at one, or press and slide on a
 * phone, to see the track, your score and your friends' average. A mouse click
 * picks the track. Everything here is also in the album page's track list, which
 * is how keyboards and screen readers get to it.
 */
export function BarReadout({ tracks, onPick, className, style, children }: {
  tracks: BarTrack[];
  onPick: (track: BarTrack) => void;
  className?: string;
  style?: CSSProperties;
  children: (active: number | null) => ReactNode;
}) {
  const [active, setActive] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const mouse = useRef(true);
  const showing = active != null;

  useEffect(() => {
    if (!showing) return;
    const hide = () => setActive(null);
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && hide();
    const escape = (e: KeyboardEvent) => e.key === "Escape" && hide();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [showing]);

  function at(clientX: number) {
    const { left, width } = box.current!.getBoundingClientRect();
    return Math.max(0, Math.min(tracks.length - 1, Math.floor(((clientX - left) / width) * tracks.length)));
  }

  if (tracks.length === 0) return null;
  const track = active == null ? null : tracks[active];
  const centre = active == null ? 0 : ((active + 0.5) / tracks.length) * 100;
  const own = tracks.flatMap((t) => (t.score == null ? [] : [t.score]));
  const rank =
    track?.score == null || own.length < 3 || Math.min(...own) === Math.max(...own) ? null
    : track.score === Math.max(...own) ? "Your best"
    : track.score === Math.min(...own) ? "Your lowest"
    : null;

  return (
    <div
      ref={box}
      className={cn("relative cursor-pointer touch-pan-y select-none [-webkit-tap-highlight-color:transparent]", className)}
      style={style}
      onPointerDown={(e) => {
        mouse.current = e.pointerType === "mouse";
        setActive(at(e.clientX));
      }}
      onPointerMove={(e) => (e.pointerType === "mouse" || e.pressure > 0) && setActive(at(e.clientX))}
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      onPointerCancel={() => setActive(null)}
      onClick={(e) => mouse.current && onPick(tracks[at(e.clientX)])}
    >
      {children(active)}
      {track ? (
        <div aria-hidden="true" className="pointer-events-none">
          <span className="absolute top-0 h-2 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${centre}%` }} />
          <div
            className="absolute bottom-full z-20 mb-1.5 w-(--wide) rounded-menu bg-ink px-3.5 py-2.5 text-left text-paper"
            style={{
              // As wide as the row, or --readout where the row is narrow; then it sits over the row's middle.
              "--wide": "min(var(--readout, 100%), 16rem)",
              left: `clamp(min(0px, (100% - var(--wide)) / 2), ${centre}% - var(--wide) / 2, max(100% - var(--wide), (100% - var(--wide)) / 2))`,
            } as CSSProperties}
          >
            <p className="line-clamp-2 text-sm leading-tight font-semibold">{(active ?? 0) + 1}. {track.name}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs leading-5 text-paper/80">
              {track.score == null ? "Not scored yet" : <span className="text-xl leading-6 font-bold text-paper tabular-nums">{trackScore(track.score)}</span>}
              {track.friends != null ? <span>Friends {albumScore(track.friends)}</span> : null}
              {rank ? <span>{rank}</span> : null}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
