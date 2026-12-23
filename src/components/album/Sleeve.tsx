import type { ReactNode } from "react";
import { coverAccent, coverTint } from "@/lib/coverTint";
import type { CoverColors } from "@/lib/types";
import { cn } from "@/lib/utils";
import { BackButton } from "./BackButton";

/**
 * A page that takes its colour from an album's cover, with the way back at the top left.
 * Only numbers come from the cover; globals.css (`.sleeve`) turns them into colours.
 */
export function Sleeve({ colors, back, actions, className, children }: {
  colors: CoverColors | null;
  /** Where Back goes when this is the first page opened. */
  back: string;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const tint = coverTint(colors);
  const accent = coverAccent(colors);
  return (
    <div className={cn("sleeve relative", className)}>
      <style>{`body{--hue:${tint.hue};--tint:${tint.strength}${accent ? `;--accent-hue:${accent.hue};--accent-tint:${accent.strength}` : ""}}`}</style>
      <header data-page-header className="pointer-events-none absolute inset-x-0 top-0 z-20 mt-0! flex justify-between *:pointer-events-auto">
        <BackButton href={back} />
        {actions}
      </header>
      {children}
    </div>
  );
}
