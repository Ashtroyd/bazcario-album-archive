import type { HeatCell } from "@/lib/yearRecap";

// One hue, light to dark (sequential), mixed from the theme so it works in dark mode too.
const LEVEL_BG = [
  "var(--ivory)",
  "color-mix(in srgb, var(--accent) 28%, var(--surface))",
  "color-mix(in srgb, var(--accent) 52%, var(--surface))",
  "color-mix(in srgb, var(--accent) 76%, var(--surface))",
  "var(--accent)",
];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Mon", "", "Wed", "", "Fri", "", ""];

function label(cell: NonNullable<HeatCell>) {
  const date = new Date(cell.date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${date}: ${cell.count === 0 ? "nothing logged" : `${cell.count} ${cell.count === 1 ? "track score or listen" : "track scores and listens"}`}`;
}

/** A calendar grid of rating and listening activity, one column per week. */
export function ActivityHeatmap({ weeks, summary }: { weeks: HeatCell[][]; summary: string }) {
  const monthAt = weeks.map((week) => {
    const first = week.find((c) => c && c.date.endsWith("-01"));
    return first ? MONTHS[Number(first.date.slice(5, 7)) - 1] : "";
  });
  return (
    <div className="space-y-2">
      <div tabIndex={0} role="group" aria-label="Activity calendar" className="overflow-x-auto pb-1">
        <div role="img" aria-label={summary} className="inline-grid gap-[3px]" style={{ gridTemplateColumns: `1.75rem repeat(${weeks.length}, 11px)` }}>
          <span />
          {monthAt.map((m, i) => (
            <span key={i} className="h-4 overflow-visible text-[10px] whitespace-nowrap text-muted">
              {m}
            </span>
          ))}
          {DAYS.map((day, row) => (
            <Row key={row} day={day} row={row} weeks={weeks} />
          ))}
        </div>
      </div>
      <div className="flex items-center justify-end gap-1.5 text-[11px] text-muted" aria-hidden>
        Less
        {LEVEL_BG.map((bg, i) => (
          <span key={i} className="h-[11px] w-[11px]" style={{ background: bg }} />
        ))}
        More
      </div>
    </div>
  );
}

function Row({ day, row, weeks }: { day: string; row: number; weeks: HeatCell[][] }) {
  return (
    <>
      <span className="pr-1 text-right text-[10px] leading-[11px] text-muted">{day}</span>
      {weeks.map((week, i) => {
        const cell = week[row];
        return cell ? (
          <span key={i} title={label(cell)} className="h-[11px] w-[11px]" style={{ background: LEVEL_BG[cell.level] }} />
        ) : (
          <span key={i} className="h-[11px] w-[11px]" />
        );
      })}
    </>
  );
}
