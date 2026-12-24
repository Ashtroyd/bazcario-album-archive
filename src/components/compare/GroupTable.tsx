import { albumScore } from "@/components/AlbumScore";
import { Avatar } from "@/components/Avatar";
import type { GroupRow } from "@/lib/groupCompare";
import { trackScore } from "@/lib/albumStory";
import { cn } from "@/lib/utils";

/** Per-track scores for a group, with a sticky track column for narrow screens. */
export function GroupTable({
  caption,
  columns,
  rows,
  overall,
  groupAverage,
  highlightId,
  hidden,
}: {
  caption: string;
  columns: { id: string; name: string; avatar: string | null }[];
  rows: GroupRow[];
  overall: (number | null)[];
  groupAverage: number | null;
  highlightId: string | null;
  /** Per person, the tracks with a score the viewer can't see yet. The scores themselves are never passed in. */
  hidden: ReadonlyMap<string, ReadonlySet<string>>;
}) {
  return (
    <div role="region" aria-label={caption} tabIndex={0} className="surface-panel overflow-x-auto overscroll-x-contain">
      <table className="w-full min-w-max border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 bg-surface py-2 pr-3 pl-4 text-left text-xs font-medium text-muted">
              Track
            </th>
            {columns.map((c) => (
              <th key={c.id} scope="col" className="px-2 py-2 text-center font-medium">
                <div className="flex flex-col items-center gap-1">
                  <Avatar url={c.avatar} name={c.name} size={32} />
                  <span className="max-w-20 truncate lg:max-w-28 text-xs text-muted" title={c.name}>
                    {c.name}
                  </span>
                </div>
              </th>
            ))}
            <th scope="col" className="px-3 py-2 text-center text-xs font-medium text-muted">
              Average
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.id}
              className={cn(
                "border-t-[0.5px] border-line",
                r.id === highlightId && "bg-ivory",
              )}
            >
              <th scope="row" className={cn("sticky left-0 z-10 max-w-44 bg-surface py-2.5 pr-3 pl-4 text-left font-normal sm:max-w-72", r.id === highlightId && "bg-[linear-gradient(var(--ivory),var(--ivory))]")}>
                <span className="mr-2 text-xs text-muted tabular-nums">{r.order}</span>
                <span className="text-ink">{r.name}</span>
              </th>
              {r.scores.map((s, i) => (
                <td key={columns[i].id} className={"px-2 py-2 text-center text-ink tabular-nums"}>
                  {s != null ? trackScore(s) : <span className="text-muted">{hidden.get(columns[i].id)?.has(r.id) ? "Hidden" : "–"}</span>}
                </td>
              ))}
              <td className={"px-3 py-2 pr-4 text-center font-semibold text-ink tabular-nums"}>
                {r.average != null ? albumScore(r.average) : <span className="text-muted">–</span>}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-line-strong">
            <th scope="row" className="sticky left-0 z-10 bg-surface py-3 pr-3 pl-4 text-left font-semibold text-ink">
              Album Score
            </th>
            {overall.map((s, i) => (
              <td key={columns[i].id} className={"px-2 py-2 text-center font-semibold text-ink tabular-nums"}>
                {s != null ? albumScore(s) : <span className="text-muted">{hidden.has(columns[i].id) ? "Hidden" : "–"}</span>}
              </td>
            ))}
            <td className={"px-3 py-2 pr-4 text-center font-bold text-ink tabular-nums"}>
              {albumScore(groupAverage)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
