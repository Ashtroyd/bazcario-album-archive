import type { CSSProperties, ReactNode } from "react";
import { albumColors, type ThemeAccent } from "@/lib/albumColors";
import type { CoverColors } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AlbumBar } from "./AlbumBar";
import { BackButton } from "./BackButton";

/** Hexes made by albumColors, never the stored strings. */
const vars = (t: ThemeAccent) => `--c-fill:${t.fill};--c-on:${t.on};--c-ink:${t.ink};--c-bar:${t.bar};--c-best:${t.best}`;

/**
 * A page about one album: neutral, with its accents worked out from the cover, and the way
 * back at the top left. globals.css (`.sleeve`) says where those accents go.
 */
export function Sleeve({ colors, back, title, actions, className, width, children }: {
  colors: CoverColors | null;
  /** Where Back goes when this is the first page opened. */
  back: string;
  /** Shown small at the top once the page's own title has scrolled away. */
  title?: string;
  actions?: ReactNode;
  className?: string;
  /** The widest it gets. 60rem unless set. */
  width?: string;
  children: ReactNode;
}) {
  const { light, dark } = albumColors(colors);
  return (
    <div className={cn("sleeve relative", className)} style={{ "--sheet": width } as CSSProperties}>
      <style>{`.sleeve{${vars(light)}}:root[data-theme="dark"] .sleeve{${vars(dark)}}`}</style>
      <AlbumBar title={title}>
        <BackButton href={back} />
        {actions}
      </AlbumBar>
      {children}
    </div>
  );
}
