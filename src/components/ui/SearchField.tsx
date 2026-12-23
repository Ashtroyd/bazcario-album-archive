import type { ComponentProps } from "react";
import { IconSearch } from "@/components/icons";
import { cn } from "@/lib/utils";

/** The one filled field: a capsule with the magnifier inside. Return searches, so there is no button. */
export function SearchField({ wrapperClassName, className, ...props }: ComponentProps<"input"> & { wrapperClassName?: string }) {
  return (
    <div className={cn("relative min-w-0", wrapperClassName)}>
      <IconSearch size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
      <input
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        className={cn("input rounded-full pl-10 dense:h-9 dense:min-h-9 dense:py-0", className)}
        {...props}
      />
    </div>
  );
}
