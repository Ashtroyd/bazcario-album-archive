import type { ReactNode } from "react";
import { coverAccent, coverTint } from "@/lib/coverTint";
import type { CoverColors } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AlbumBar } from "./AlbumBar";
import { BackButton } from "./BackButton";

/**
 * A page that takes its colour from an album's cover, with the way back at the top left.
 * Only numbers come from the cover; globals.css (`.sleeve`) turns them into colours.
 */
export function Sleeve({ colors, back, title, actions, className, children }: {
  colors: CoverColors | null;
  /** Where Back goes when this is the first page opened. */
  back: string;
  /** Shown small at the top once the page's own title has scrolled away. */
  title?: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const tint = coverTint(colors);
  const accent = coverAccent(colors);
  return (
    <div className={cn("sleeve relative", className)}>
      <style>{`body{--hue:${tint.hue};--tint:${tint.strength}${accent ? `;--accent-hue:${accent.hue};--accent-tint:${accent.strength}` : ""}}`}</style>
      <AlbumBar title={title}>
        <BackButton href={back} />
        {actions}
      </AlbumBar>
      {children}
    </div>
  );
}
