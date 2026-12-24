import { cn } from "@/lib/utils";

/** Simple horizontal bar chart for small labelled counts. */
export function StatBars({
  data,
  labelWidth = "w-14",
  valueWidth = "w-7",
  format = String,
}: {
  data: { label: string; value: number }[];
  labelWidth?: string;
  valueWidth?: string;
  /** How each value reads beside its bar. */
  format?: (value: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <dl className="space-y-2.5">
      {data.map((d) => (
        <div key={d.label} className="flex items-center gap-3 text-sm">
          <dt className={cn("shrink-0 truncate text-body", labelWidth)} title={d.label}>{d.label}</dt>
          <dd className="flex min-w-0 flex-1 items-center gap-3">
            <span aria-hidden className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-ivory">
              <span className="block h-full rounded-full bg-accent" style={{ width: `${(d.value / max) * 100}%` }} />
            </span>
            <span className={cn("shrink-0 text-right text-muted tabular-nums", valueWidth)}>{format(d.value)}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
