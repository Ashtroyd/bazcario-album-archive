import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth";
import { AlbumScore, albumScore } from "@/components/AlbumScore";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatBars } from "@/components/StatBars";
import {
  computeRatingStats,
  type GroupStat,
  type StatsAlbumRow,
} from "@/lib/stats";
import { TrackBars } from "@/components/library/TrackBars";
import { trackScore } from "@/lib/albumStory";
import { artistHref } from "@/lib/artist-link";
import { coverTint } from "@/lib/coverTint";
import {
  lovedArtists,
  lovedGenres,
  openersAndClosers,
  spreadAlbums,
  type AlbumSpread,
  type EndPattern,
  type LovedGroups,
  type OpenersAndClosers,
} from "@/lib/ratingPatterns";
import type { CoverColors } from "@/lib/types";
import { UnfinishedNote } from "@/components/UnfinishedNote";
import { loadNamedTrackScores, scoredPerAlbum, splitFinished, type TrackTotal } from "@/lib/finished";

export const metadata: Metadata = { title: "Stats" };

type RatingRow = {
  overall_rating: number | string | null;
  album: ({
    id: string;
    title: string;
    artist: string;
    genre: string | null;
    release_year: number | null;
    cover_colors: CoverColors | null;
  } & TrackTotal) | null;
};

export default async function StatsPage() {
  const user = await requireUser();
  const supabase = await createClient();

  const [{ data: ratingsData }, trackScores] = await Promise.all([
    supabase
      .from("ratings")
      .select("overall_rating, album:albums(id, title, artist, genre, release_year, cover_colors, tracks(count))")
      .eq("user_id", user.id),
    loadNamedTrackScores(supabase, user.id),
  ]);

  // Averages and rankings only use albums with every track scored.
  const { finished, unfinished } = splitFinished((ratingsData ?? []) as unknown as RatingRow[], scoredPerAlbum(trackScores));
  const albums: StatsAlbumRow[] = finished
    .map((r) => ({
      albumId: r.album!.id,
      title: r.album!.title,
      artist: r.album!.artist,
      genre: r.album!.genre,
      releaseYear: r.album!.release_year,
      overall: r.overall_rating == null ? null : Number(r.overall_rating),
    }));
  const tracks = trackScores.map((t) => ({
    rating: Number(t.rating),
    replayValue: t.replay_value,
  }));

  const stats = computeRatingStats(albums, tracks);

  // Patterns within albums, from finished albums only and in running order.
  const tints = new Map(finished.map((r) => [r.album!.id, coverTint(r.album!.cover_colors)]));
  const albumTracks = trackScores
    .flatMap((t) => (t.track && tints.has(t.track.album_id) ? [{ id: t.track.id, name: t.track.name, albumId: t.track.album_id, trackOrder: t.track.track_order, rating: Number(t.rating) }] : []))
    .sort((a, b) => a.trackOrder - b.trackOrder);
  const genres = lovedGenres(albums);
  const artists = lovedArtists(albums);
  const ends = openersAndClosers(albumTracks);
  const spreads = spreadAlbums(albums, albumTracks);
  const spreadRows = (rows: AlbumSpread[]): SpreadRow[] =>
    rows.map((row) => {
      const { hue, strength } = tints.get(row.albumId)!;
      const tracks = albumTracks.filter((t) => t.albumId === row.albumId).map((t) => ({ id: t.id, name: t.name, score: t.rating, friends: null }));
      return { ...row, bars: { id: row.albumId, hue, tint: strength, tracks } };
    });

  const headline = [
    { label: "Albums finished", value: String(stats.scoredAlbumCount) },
    { label: "Tracks rated", value: String(stats.trackCount) },
    { label: "Average album", value: albumScore(stats.albumAverage) },
    { label: "Median track", value: stats.trackMedian == null ? "–" : trackScore(stats.trackMedian) },
  ];

  return (
    <div className="space-y-6">
      <PageHeader phoneBack="/" title="Stats" subtitle="How you rate, worked out from every score you’ve saved." />

      <dl className="card grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
        {headline.map((s) => (
          <div key={s.label}>
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className="mt-0.5 stat">{s.value}</dd>
          </div>
        ))}
      </dl>

      <UnfinishedNote count={unfinished.filter((r) => r.overall_rating != null).length} />

      {stats.scoredAlbumCount === 0 ? (
        <div className="card text-center text-sm text-muted">
          Score every track on an album and your stats will appear here.{" "}
          <Link href="/albums?scope=all" className="text-accent-ink hover:underline">
            Browse Albums
          </Link>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <LovedPanel title="Genres You Score Highest" fallbackTitle="Average by Genre" loved={genres} all={stats.byGenre} one="genre" many="genres" empty="Add genres to your albums to see this." />
            <LovedPanel title="Artists You Score Highest" fallbackTitle="Most-Rated Artists" loved={artists} all={stats.topArtists} one="artist" many="artists" empty="No artists yet." hrefOf={artistHref} />
          </div>

          <Panel title="Openers and Closers">
            <Ends ends={ends} />
          </Panel>

          {spreads.consistent.length > 0 || spreads.upAndDown.length > 0 ? (
            <section className="space-y-3">
              <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
                <Panel title="Most Consistent">
                  <SpreadList rows={spreadRows(spreads.consistent)} />
                </Panel>
                <Panel title="Most Up and Down">
                  <SpreadList rows={spreadRows(spreads.upAndDown)} />
                </Panel>
              </div>
              <p className="text-xs text-muted">
                ± is roughly how far a track usually lands from that album’s average. From {spreads.albums} finished albums with 6 or more tracks.
              </p>
            </section>
          ) : null}

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Your Highest Scores">
              <AlbumList rows={stats.best} />
            </Panel>
            {stats.worst.length > 0 && (
              <Panel title="Your Lowest Scores">
                <AlbumList rows={stats.worst} />
              </Panel>
            )}
          </div>

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Album Scores">
              <StatBars data={stats.albumDistribution} />
            </Panel>
            <Panel title="Track Scores">
              <StatBars data={stats.trackDistribution} />
            </Panel>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-2">
            <Panel title="Average by Decade">
              <GroupTable rows={stats.byDecade} empty="Add release years to see this." />
            </Panel>
            <Panel title="Replay Value">
              {stats.replayValues.some((r) => r.value > 0) ? (
                <StatBars
                  data={stats.replayValues}
                  labelWidth="w-20"
                />
              ) : (
                <p className="text-sm text-muted">
                  Set replay value on tracks to see this.
                </p>
              )}
            </Panel>
          </div>
        </>
      )}

      <section>
        <h2 className="mb-3 section-title">Your Data</h2>
        <div className="list-group">
          <a href="/api/export?format=csv" className="list-row text-accent-ink" download>Export as CSV</a>
          <a href="/api/export?format=xlsx" className="list-row text-accent-ink" download>Export as Excel</a>
        </div>
      </section>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-3 section-title">{title}</h2>
      {children}
    </section>
  );
}

/** Where a row's name leads, if anywhere. */
type HrefOf = (label: string) => string | null;

/** How many genres or artists to rank. */
const MAX_LOVED = 6;

/** Ranked by liking once enough groups have a few albums each; until then, the plain averages. */
function LovedPanel({ title, fallbackTitle, loved, all, one, many, empty, hrefOf }: { title: string; fallbackTitle: string; loved: LovedGroups; all: GroupStat[]; one: string; many: string; empty: string; hrefOf?: HrefOf }) {
  if (!loved.hasFavourite) {
    return (
      <Panel title={fallbackTitle}>
        <GroupTable rows={all} empty={empty} hrefOf={hrefOf} />
        {all.length > 0 && loved.groups.length < 2 ? (
          <p className="mt-3 text-xs text-muted">
            Finish {loved.minAlbums} albums {one === "artist" ? "by" : "in"} at least two {many} to see which you score highest.
          </p>
        ) : null}
      </Panel>
    );
  }
  return (
    <Panel title={title}>
      <ol>
        {loved.groups.slice(0, MAX_LOVED).map((row) => {
          const href = hrefOf?.(row.label);
          return (
            <li key={row.label} className="relative flex items-center justify-between gap-3 border-t-[0.5px] border-line py-2 first:border-t-0">
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm wrap-break-word text-ink">
                  {href ? <Link href={href} className="after:absolute after:inset-0 hover:underline">{row.label}</Link> : row.label}
                </span>
                <span className="block text-xs text-muted tabular-nums">{row.albums} albums, average {albumScore(row.average)}</span>
              </span>
              <span className="shrink-0 text-lg font-bold tracking-[-0.01em] text-ink tabular-nums">{signed(row.fromUsual)}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-xs text-muted">
        Points above or below your average album, {albumScore(loved.usual)}. The more albums, the more an average counts in the order.
        {loved.smallGroups > 0 ? ` ${loved.smallGroups} ${loved.smallGroups === 1 ? `${one} with fewer than ${loved.minAlbums} finished albums isn’t` : `${many} with fewer than ${loved.minAlbums} finished albums aren’t`} shown.` : ""}
      </p>
    </Panel>
  );
}

/** "+0.8", "−0.4" or "0.0". */
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}`;

function Ends({ ends }: { ends: OpenersAndClosers }) {
  if (!ends.opener || !ends.closer) {
    return (
      <p className="text-sm text-muted">
        Finish {ends.missingAlbums} more {ends.missingAlbums === 1 ? "album" : "albums"} with 6 or more tracks to see whether you score first and last tracks differently.
      </p>
    );
  }
  return (
    <>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
        <End name="First tracks" pattern={ends.opener} albums={ends.albums} />
        <End name="Last tracks" pattern={ends.closer} albums={ends.albums} />
      </dl>
      <p className="mt-4 text-xs text-muted">Compared with the other tracks on the same album, across {ends.albums} finished albums with 6 or more tracks.</p>
    </>
  );
}

function End({ name, pattern, albums }: { name: string; pattern: EndPattern; albums: number }) {
  const { verdict, gap } = pattern;
  return (
    <div>
      <dt className="text-xs text-muted">{name}</dt>
      <dd className="mt-0.5">
        <span className="block text-lg font-bold tracking-[-0.015em]">
          {verdict === "no pattern" ? "No clear pattern" : `You score them ${verdict}`}
        </span>
        <span className="mt-0.5 block text-sm text-body">
          {albumScore(pattern.average)} on average, against {albumScore(pattern.restAverage)} for the rest.
          {gap === 0 ? "" : ` ${gap > 0 ? "Higher" : "Lower"} on ${gap > 0 ? pattern.higherOn : pattern.lowerOn} of ${albums} albums.`}
        </span>
      </dd>
    </div>
  );
}

type SpreadRow = AlbumSpread & { bars: React.ComponentProps<typeof TrackBars>["album"] };

function SpreadList({ rows }: { rows: SpreadRow[] }) {
  if (!rows.length) return <p className="text-sm text-muted">Nothing stands out yet.</p>;
  return (
    <ol className="space-y-3">
      {rows.map((row) => (
        <li key={row.albumId}>
          <Link href={`/album/${row.albumId}`} className="-mx-2 flex min-h-13 items-center justify-between gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-ivory">
            <span className="min-w-0">
              <span className="block truncate album-name text-sm">{row.title}</span>
              <span className="block truncate text-xs text-muted">{row.artist}</span>
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <span className="block text-lg leading-6 font-bold tracking-[-0.01em] text-ink">±{row.spread.toFixed(1)}</span>
              <span className="block text-xs text-muted">
                {row.lowest === row.highest ? `All ${trackScore(row.lowest)}` : `${trackScore(row.lowest)} to ${trackScore(row.highest)}`}
              </span>
            </span>
          </Link>
          <TrackBars album={row.bars} className="pt-1" height="h-10" />
        </li>
      ))}
    </ol>
  );
}

function GroupTable({ rows, empty, hrefOf }: { rows: GroupStat[]; empty: string; hrefOf?: HrefOf }) {
  if (!rows.length) return <p className="text-sm text-muted">{empty}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted">
          <th className="pb-1 font-medium">Name</th>
          <th className="pb-1 text-right pl-3 font-medium">Albums</th>
          <th className="pb-1 text-right pl-4 font-medium">Average</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const href = hrefOf?.(row.label);
          return (
            <tr key={row.label} className="border-t-[0.5px] border-line">
              <td className="w-full max-w-0 truncate py-2 pr-2 text-ink" title={row.label}>
                {href ? <Link href={href} className="-my-2 block truncate py-3 hover:underline dense:py-2">{row.label}</Link> : row.label}
              </td>
              <td className="py-2 text-right text-muted tabular-nums">{row.count}</td>
              <td className="py-2 text-right">
                <AlbumScore score={row.average} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function AlbumList({ rows }: { rows: StatsAlbumRow[] }) {
  return (
    <ol className="-mx-2 -mb-2">
      {rows.map((row) => (
        <li key={row.albumId}>
          <Link href={`/album/${row.albumId}`} className="flex min-h-13 items-center justify-between gap-3 rounded-lg px-2 py-1 transition-colors hover:bg-ivory">
            <span className="min-w-0">
              <span className="block truncate album-name text-sm">{row.title}</span>
              <span className="block truncate text-xs text-muted">{row.artist}</span>
            </span>
            <AlbumScore score={row.overall} className="text-lg" />
          </Link>
        </li>
      ))}
    </ol>
  );
}
