import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { ReplayBadge } from "@/components/ReplayBadge";
import type { ReplayValue } from "@/lib/types";
import { albumScore } from "@/components/AlbumScore";
import { trackScore } from "@/lib/albumStory";
import { cn, formatDate } from "@/lib/utils";

export type Side = {
  rating: number | null;
  replay: ReplayValue | null;
  notes: string | null;
} | null;

export type RatingRow = {
  user_id: string;
  overall_rating: number | null;
  first_listen_date: string | null;
  favorite_track_id: string | null;
  least_favorite_track_id: string | null;
  notes: string | null;
};

/** Centred cover and title at the top of a comparison. */
export function CompareHeading({ cover, title, album, detail }: { cover: string | null; title: string; album: string; detail?: string }) {
  return (
    <div className="text-center">
      <CoverImage url={cover} alt="" sizes="128px" priority className="mx-auto size-32 rounded-cover shadow-[0_12px_32px_rgb(0_0_0/0.28)]" />
      <h1 className="page-title mt-4">{title}</h1>
      <p className="mt-1! text-base text-balance break-words text-muted">
        <span className="font-semibold text-ink">{album}</span>{detail ? `, ${detail}` : null}
      </p>
    </div>
  );
}

export function PersonHeader({ name, avatarUrl, avatarName, overall, hidden = false }: {
  name: string;
  avatarUrl?: string | null;
  avatarName?: string | null;
  overall: number | null;
  /** There is a score, but the viewer can't see it yet. */
  hidden?: boolean;
}) {
  return (
    <div className="card flex flex-col items-center gap-1 text-center">
      <Avatar url={avatarUrl} name={avatarName ?? name} size={44} />
      <span className="mt-1 max-w-full text-sm wrap-anywhere text-muted">{name}</span>
      <span className={overall != null ? "stat" : "stat text-muted"}>{overall != null ? albumScore(overall) : hidden ? "Hidden" : "–"}</span>
    </div>
  );
}

export function DetailColumn({ rating, trackName }: { rating: RatingRow | null; trackName: (tid: string | null) => string | null }) {
  const rows = [
    ["First listen", rating?.first_listen_date ? formatDate(rating.first_listen_date) : null],
    ["Favourite", trackName(rating?.favorite_track_id ?? null)],
    ["Least favourite", trackName(rating?.least_favorite_track_id ?? null)],
    ["Notes", rating?.notes ?? null],
  ].filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <div className="card">
      {rows.length === 0 ? (
        <p className="text-sm text-muted">No details.</p>
      ) : (
        <dl className="space-y-2.5">
          {rows.map(([label, text]) => (
            <div key={label}>
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-sm break-words whitespace-pre-wrap text-ink">{text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** One person's half of a track row. The number gets a filled shape when you're 3 or more apart.
 *  `hidden` says there is a score the viewer can't see yet; the score itself is never passed in. */
export function TrackSide({ side, label, far, hidden = false }: { side: Side; label: string; far: boolean; hidden?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
        <span className={cn("text-xl font-bold tabular-nums", side?.rating == null ? "text-muted" : "text-ink", far && "-ml-2 rounded-[0.625rem] bg-ivory px-2")}>
          {side?.rating == null ? (hidden ? "Hidden" : "–") : trackScore(side.rating)}
        </span>
        <ReplayBadge value={side?.replay ?? null} />
      </p>
      {side?.notes ? <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-muted">{side.notes}</p> : null}
    </div>
  );
}
