import type { Metadata } from "next";
import Link from "next/link";
import { cache, type ReactNode } from "react";
import { albumScore } from "@/components/AlbumScore";
import { CoverImage } from "@/components/CoverImage";
import { LibraryItem } from "@/components/library/LibraryItem";
import { ScoreStack } from "@/components/ScoreBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { albumCountLine, artistParam, artistSummary, topTracks, type ArtistSummary } from "@/lib/artist";
import { loadArtist, type ArtistPageData } from "@/lib/artist-data";
import { requireUser } from "@/lib/auth";
import { LARGE_GRID } from "@/lib/library";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

type ArtistPageProps = { searchParams: Promise<{ name?: string | string[] }> };

/** Once per request: the title and the page need the same rows. */
const getArtist = cache(async (name: string) => {
  const user = await requireUser();
  return name ? loadArtist(await createClient(), user.id, name) : null;
});

const back = { href: "/albums", label: "Library", previous: true };
const RELEASES = "/activity?view=releases";

export async function generateMetadata({ searchParams }: ArtistPageProps): Promise<Metadata> {
  const name = artistParam((await searchParams).name);
  return { title: (await getArtist(name))?.name ?? "Artist" };
}

export default async function ArtistPage({ searchParams }: ArtistPageProps) {
  const name = artistParam((await searchParams).name);
  const artist = await getArtist(name);
  if (!artist) return <Unknown name={name} />;

  const { albums, songs } = artist;
  const summary = artistSummary(albums);
  const top = topTracks(albums);

  return (
    <div className="space-y-8">
      <PageHeader title={artist.name} subtitle={albumCountLine(summary)} back={back} />

      {summary.tracksScored > 0 ? (
        <Summary summary={summary} />
      ) : albums.length > 0 ? (
        <p className="text-body">{albums.length === 1 ? "You haven’t scored this album yet. Open it and start with track 1." : "You haven’t scored any of these yet. Pick one and start with track 1."}</p>
      ) : null}

      {albums.length > 0 ? (
        <Section title="Albums">
          <ul className={LARGE_GRID}>
            {albums.map((album, i) => (
              <li key={album.id} className="min-w-0">
                <LibraryItem
                  album={album}
                  view="large"
                  scope="all"
                  showSplit={false}
                  priority={i < 4}
                  onArtistPage={{ scoredBy: artist.scoredBy.get(album.id) ?? null }}
                />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {top.length > 0 ? (
        <Section title="Your Top Tracks">
          <ol className="list-group [--row-inset:4.75rem]">
            {top.map((t) => (
              <li key={t.id}>
                <Link href={`/album/${t.albumId}#track-${t.id}`} className="list-row">
                  <Row cover={t.cover} title={t.name} detail={t.album} />
                  <ScoreStack score={t.score} exact />
                </Link>
              </li>
            ))}
          </ol>
        </Section>
      ) : null}

      {songs.length > 0 ? (
        <Section title="Your Songs" link={<Link href="/songs" className="see-all">All Songs</Link>}>
          <ul className="list-group [--row-inset:4.75rem]">
            {songs.map((s) => (
              <li key={s.id} className="list-row">
                <Row cover={s.cover} title={s.title} detail={s.album} />
                <ScoreStack score={s.score} exact />
              </li>
            ))}
          </ul>
        </Section>
      ) : null}

      {artist.followed ? <Releases releases={artist.releases} /> : (
        <p className="text-sm text-muted">
          Want to hear about new records?{" "}
          <Link href={RELEASES} className="see-all text-sm">Follow on the Releases page</Link>
        </p>
      )}
    </div>
  );
}

function Summary({ summary }: { summary: ArtistSummary }) {
  const { average, finished, albums, tracks, tracksScored } = summary;
  return (
    <dl className="card grid grid-cols-2 items-end gap-x-4 gap-y-5 sm:grid-cols-3">
      <div className="max-sm:col-span-2">
        <dt className="text-xs text-muted">Your average</dt>
        {average == null ? (
          <dd className="mt-0.5 text-sm text-body">No average yet. Finish an album and it starts here.</dd>
        ) : (
          <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5">
            <span className="stat text-5xl">{albumScore(average)}</span>
            <span className="text-sm text-muted">from {finished} finished album{finished === 1 ? "" : "s"}</span>
          </dd>
        )}
      </div>
      <Count label="Albums finished" n={finished} of={albums} />
      <Count label="Tracks scored" n={tracksScored} of={tracks} />
    </dl>
  );
}

function Count({ label, n, of }: { label: string; n: number; of: number }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 stat">
        {n} <span className="text-sm font-normal tracking-normal text-muted">of {of}</span>
      </dd>
    </div>
  );
}

function Section({ title, note, link, children }: { title: string; note?: string; link?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5">
          <h2 className="section-title">{title}</h2>
          {note ? <span className="text-sm text-muted">{note}</span> : null}
        </div>
        {link}
      </div>
      {children}
    </section>
  );
}

function Row({ cover, title, detail }: { cover: string | null; title: string; detail: string | null }) {
  return (
    <>
      <CoverImage url={cover} alt="" className="size-12 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 album-name break-words">{title}</span>
        {detail ? <span className="block truncate text-sm text-muted">{detail}</span> : null}
      </span>
    </>
  );
}

function Releases({ releases }: { releases: ArtistPageData["releases"] }) {
  return (
    <Section title="New Releases" note="Following" link={<Link href={RELEASES} className="see-all">All Releases</Link>}>
      {releases.length === 0 ? (
        <p className="card text-sm text-muted">Nothing new that isn’t already in the archive.</p>
      ) : (
        <ul className="list-group [--row-inset:4.75rem]">
          {releases.map((r) => (
            <li key={r.id} className="list-row">
              <Row cover={r.cover_url} title={r.title} detail={[r.release_date ? formatDate(r.release_date) : null, r.album_type === "ep" ? "EP" : r.album_type].filter(Boolean).join(", ")} />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Unknown({ name }: { name: string }) {
  return (
    <div className="space-y-6">
      <PageHeader title={name || "Artist"} back={back} />
      <div className="card max-w-md space-y-4">
        <p className="text-body">{name ? "Nothing by them in the archive yet." : "Tap an artist’s name on an album to see everything by them."}</p>
        <Link href="/albums?scope=all" className="btn btn-outline">Browse the Library</Link>
      </div>
    </div>
  );
}
