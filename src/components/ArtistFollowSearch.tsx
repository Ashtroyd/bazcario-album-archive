"use client";

import { useState, useTransition } from "react";
import {
  searchArtistsAction,
  followArtist,
  type ArtistSearchResult,
} from "@/app/actions/artists";
import { Avatar } from "@/components/Avatar";

const regionNames = typeof Intl.DisplayNames !== "undefined" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;

function formatMeta(a: ArtistSearchResult): string | null {
  const meta = a.meta;
  const parts: string[] = [];
  if (a.genre) parts.push(a.genre);
  if (!meta) return parts.length > 0 ? parts.join(" · ") : null;
  if (meta.type) parts.push(meta.type);
  const country = meta.country ? (regionNames?.of(meta.country) ?? meta.country) : null;
  if (country) parts.push(country);
  if (meta.beginYear) parts.push(meta.endYear ? `${meta.beginYear}–${meta.endYear}` : `${meta.beginYear}–present`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function ArtistFollowSearch({ followedIds }: { followedIds: string[] }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ArtistSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [pending, startSearch] = useTransition();
  const [followed, setFollowed] = useState<Set<string>>(new Set(followedIds));
  const [, startFollow] = useTransition();

  function doSearch(e: React.FormEvent) {
    e.preventDefault();
    startSearch(async () => {
      const r = await searchArtistsAction(q);
      setResults(r);
      setSearched(true);
    });
  }

  function follow(a: ArtistSearchResult) {
    setFollowed((prev) => new Set(prev).add(a.id));
    startFollow(async () => {
      const fd = new FormData();
      fd.set("apple_artist_id", a.id);
      fd.set("name", a.name);
      await followArtist(fd);
    });
  }

  return (
    <div className="card space-y-3">
      <div>
        <h2 className="card-title">Follow an Artist</h2>
        <p className="mt-0.5 text-sm text-muted">Their new music shows up here.</p>
      </div>
      <form onSubmit={doSearch} className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Artist name"
          aria-label="Search Apple Music for an artist"
          className="input"
        />
        <button
          type="submit"
          disabled={pending || q.trim().length < 2}
          className="btn btn-outline whitespace-nowrap"
        >
          {pending ? "Searching…" : "Search"}
        </button>
      </form>

      {searched && results.length === 0 && (
        <p role="status" className="text-sm text-muted">No artists found.</p>
      )}

      {results.length > 0 && (
        <ul>
          {results.map((a) => {
            const isFollowed = followed.has(a.id);
            const meta = formatMeta(a);
            return (
              <li key={a.id} className="flex min-h-[3.75rem] items-center gap-3 border-line py-2 not-first:border-t-[0.5px]">
                <Avatar url={null} name={a.name} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{a.name}</p>
                  {meta && <p className="truncate text-xs text-muted">{meta}</p>}
                  {a.url && (
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-8 items-center text-sm text-accent-ink hover:underline"
                    >
                      Check on Apple Music ↗
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isFollowed}
                  onClick={() => follow(a)}
                  className="btn btn-outline shrink-0"
                >
                  {isFollowed ? "Following" : "Follow"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
