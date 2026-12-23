import type { HeatCell, MonthCount } from "@/lib/yearRecap";
import { recapLabel } from "@/lib/recap-month";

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
const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];

function label(cell: NonNullable<HeatCell>) {
  const date = new Date(cell.date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `${date}: ${cell.count === 0 ? "nothing logged" : `${cell.count} ${cell.count === 1 ? "track score or listen" : "track scores and listens"}`}`;
}

/**
 * When you scored and listened: a bar per month on phones, where a year of days
 * can't fit, and a square per day from 640px. Neither needs to scroll.
 */
export function ActivityHeatmap({ weeks, months, summary }: { weeks: HeatCell[][]; months: MonthCount[]; summary: string }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <>
      <div role="img" aria-label={`${summary} ${months.filter((m) => m.count).map((m) => `${recapLabel(m.month)}: ${m.count}`).join(", ")}`} className="flex items-end gap-1 sm:hidden">
        {months.map((m) => (
          <div key={m.month} className="min-w-0 flex-1 text-center text-[0.6875rem] leading-4 text-muted tabular-nums">
            <div className="flex h-32 flex-col justify-end">
              {m.count ? <span className="text-ink">{m.count}</span> : null}
              <span className="block rounded-[4px]" style={{ height: m.count ? `${Math.max(4, (m.count / max) * 80)}%` : 3, background: m.count ? "var(--accent)" : "var(--ivory)" }} />
            </div>
            {/* First letters only: twelve short names don't fit on a phone. */}
            <span className="mt-1 block">{monthName(m.month)[0]}</span>
          </div>
        ))}
      </div>

      <div className="hidden space-y-3 sm:block">
        <div role="img" aria-label={summary} className="grid gap-[2px]" style={{ gridTemplateColumns: `2rem repeat(${weeks.length}, minmax(0, 1fr))` }}>
          <span />
          {weeks.map((week, i) => {
            const first = week.find((c) => c?.date.endsWith("-01"));
            return <span key={i} className="h-5 w-0 text-[0.6875rem] leading-4 whitespace-nowrap text-muted">{first ? monthName(first.date) : ""}</span>;
          })}
          {DAYS.map((day, row) => (
            <Row key={row} day={day} row={row} weeks={weeks} />
          ))}
        </div>
        <div className="flex items-center justify-end gap-1.5 text-xs text-muted" aria-hidden>
          Less
          {LEVEL_BG.map((bg, i) => (
            <span key={i} className="size-3 rounded-[3px]" style={{ background: bg }} />
          ))}
          More
        </div>
      </div>
    </>
  );
}

function Row({ day, row, weeks }: { day: string; row: number; weeks: HeatCell[][] }) {
  return (
    <>
      <span className="flex h-0 min-h-full items-center text-[0.6875rem] leading-none text-muted">{day}</span>
      {weeks.map((week, i) => {
        const cell = week[row];
        return cell ? (
          <span key={i} title={label(cell)} className="aspect-square rounded-[3px]" style={{ background: LEVEL_BG[cell.level] }} />
        ) : (
          <span key={i} className="aspect-square" />
        );
      })}
    </>
  );
}
