import { Avatar } from "@/components/Avatar";
import type { GroupRow } from "@/lib/groupCompare";
import { cn, formatScore, scoreColor } from "@/lib/utils";

/** Per-track scores for a group, with a sticky track column for narrow screens. */
export function GroupTable({
  caption,
  columns,
  rows,
  overall,
  groupAverage,
  highlightId,
}: {
  caption: string;
  columns: { id: string; name: string; avatar: string | null }[];
  rows: GroupRow[];
  overall: (number | null)[];
  groupAverage: number | null;
  highlightId: string | null;
}) {
  return (
    <div className="surface-panel overflow-x-auto">
      <table className="w-full min-w-max border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-xs font-medium text-muted">
              Track
            </th>
            {columns.map((c) => (
              <th key={c.id} scope="col" className="px-2 py-2 text-center font-medium">
                <div className="flex flex-col items-center gap-1">
                  <Avatar url={c.avatar} name={c.name} size={26} />
                  <span className="max-w-16 truncate text-[11px] text-body" title={c.name}>
                    {c.name}
                  </span>
                </div>
              </th>
            ))}
            <th scope="col" className="px-3 py-2 text-center text-xs font-medium text-muted">
              Avg
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              className={cn(
                "border-b border-line last:border-0",
                r.id === highlightId && "bg-accent-soft",
              )}
            >
              <th scope="row" className={cn("sticky left-0 z-10 max-w-44 px-3 py-2 text-left font-normal sm:max-w-72", r.id === highlightId ? "bg-accent-soft" : "bg-surface")}>
                <span className="mr-1.5 text-xs text-muted tabular-nums">{r.order}</span>
                <span className="text-ink">{r.name}</span>
              </th>
              {r.scores.map((s, i) => (
                <td key={columns[i].id} className={cn("px-2 py-2 text-center tabular-nums", scoreColor(s))}>
                  {s != null ? formatScore(s) : <span className="text-muted">–</span>}
                </td>
              ))}
              <td className={cn("px-3 py-2 text-center font-semibold tabular-nums", scoreColor(r.average))}>
                {r.average != null ? formatScore(r.average) : <span className="text-muted">–</span>}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-line">
            <th scope="row" className="sticky left-0 z-10 bg-surface px-3 py-2 text-left text-xs font-semibold text-muted uppercase">
              Album score
            </th>
            {overall.map((s, i) => (
              <td key={columns[i].id} className={cn("px-2 py-2 text-center font-semibold tabular-nums", scoreColor(s))}>
                {s != null ? formatScore(s) : <span className="text-muted">–</span>}
              </td>
            ))}
            <td className={cn("px-3 py-2 text-center font-bold tabular-nums", scoreColor(groupAverage))}>
              {groupAverage != null ? formatScore(groupAverage) : "–"}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
