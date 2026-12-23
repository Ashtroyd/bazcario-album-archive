import { cn } from "@/lib/utils";
import { IconReplay } from "@/components/icons";
import type { ReplayValue } from "@/lib/types";

export function ReplayBadge({
  value,
  className,
}: {
  value: ReplayValue | null | undefined;
  className?: string;
}) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs whitespace-nowrap text-muted",
        className,
      )}
    >
      <IconReplay size={13} />
      {value} replay
    </span>
  );
}
