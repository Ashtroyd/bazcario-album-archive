import { IconChevronDown } from "@/components/icons";
import { trackScore } from "@/lib/albumStory";
import { formatScore } from "@/lib/utils";

const summary = "flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 text-sm text-ink [&::-webkit-details-marker]:hidden";
const chevron = <IconChevronDown size={16} className="shrink-0 text-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" />;

/** The quiet facts under the track list: how the score is worked out, and what you've changed. */
export function ScoreDetails({ overall, scored, weighted, changes }: {
  overall: number;
  scored: number;
  weighted: number | null;
  changes: { first: number | null; changed: { id: string; name: string; from: number; to: number }[] };
}) {
  return (
    <div className="list-group">
      <details className="group">
        <summary className={summary}>How your score is worked out{chevron}</summary>
        <p className="max-w-prose px-4 pb-3.5 text-sm text-muted">
          {formatScore(overall)} is the average of your {scored} track score{scored === 1 ? "" : "s"}.
          {weighted != null ? ` Counting longer tracks for more, it is ${formatScore(weighted)}.` : ""}
        </p>
      </details>
      {changes.changed.length > 0 && changes.first != null ? (
        <details className="group">
          <summary className={summary}>
            {`You’ve changed ${changes.changed.length} score${changes.changed.length === 1 ? "" : "s"}`}
            {chevron}
          </summary>
          <div className="px-4 pb-3.5 text-sm text-muted">
            <p>Your first scores averaged {formatScore(changes.first)}. Now it’s {formatScore(overall)}.</p>
            <ul className="mt-1.5 max-w-md">
              {changes.changed.map((c) => (
                <li key={c.id} className="flex min-h-8 items-baseline gap-3">
                  <span className="min-w-0 flex-1 truncate text-ink">{c.name}</span>
                  <span className="tabular-nums">{trackScore(c.from)} to {trackScore(c.to)}</span>
                  <span className="w-16 text-right font-semibold text-ink tabular-nums">{c.to > c.from ? "up" : "down"} {trackScore(Math.abs(c.to - c.from))}</span>
                </li>
              ))}
            </ul>
          </div>
        </details>
      ) : null}
    </div>
  );
}
