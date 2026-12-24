"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { setArtistReview, unfollowArtist } from "@/app/actions/artists";
import type { FollowSource } from "@/lib/types";
import { artistHref } from "@/lib/artist-link";
import { lostConnection } from "@/lib/lostConnection";

export type FollowedArtistRow = { id: string; name: string; source: FollowSource };

function ArtistName({ name }: { name: string }) {
  const href = artistHref(name);
  if (!href) return <span className="block wrap-anywhere">{name}</span>;
  return <Link href={href} className="relative block rounded-thumb wrap-anywhere after:absolute after:inset-x-0 after:-inset-y-3 hover:underline">{name}</Link>;
}

export function FollowedArtistsList({ artists }: { artists: FollowedArtistRow[] }) {
  const [optimisticArtists, removeOptimistic] = useOptimistic(
    artists,
    (state, id: string) => state.filter((a) => a.id !== id),
  );
  const [, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function reviewAgain(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await setArtistReview(id, "spotify").catch(lostConnection("Couldn’t update that artist."));
      if (!result.ok) setError(result.error);
    });
  }

  function unfollow(id: string) {
    setError(null);
    startTransition(async () => {
      removeOptimistic(id);
      const fd = new FormData();
      fd.set("id", id);
      const failed = await unfollowArtist(fd).catch(lostConnection("You’re still following that artist."));
      if (failed) setError(failed.error);
    });
  }

  return (
    <section>
      <h2 className="mb-3 section-title">
        Following {optimisticArtists.length > 0 ? <span className="text-base font-normal tracking-normal text-muted">{optimisticArtists.length}</span> : null}
      </h2>
      {error ? <p role="alert" className="mb-3 px-4 text-sm text-danger">{error}</p> : null}
      {optimisticArtists.length === 0 ? (
        <p className="card text-sm text-muted">Nobody yet. Search above to add an artist.</p>
      ) : (
        <ul className="list-group">
          {optimisticArtists.map((a) => (
            <li key={a.id} className="list-row dense:py-1">
              <span className="min-w-0 flex-1">
                <ArtistName name={a.name} />
                {a.source !== "apple" ? <span className="block text-xs text-muted">Releases checked on Spotify</span> : null}
              </span>
              {a.source === "spotify_kept" ? (
                <button type="button" onClick={() => reviewAgain(a.id)} className="btn btn-ghost shrink-0 px-3" aria-label={`Look for ${a.name} on Apple Music again`}>
                  Check Again
                </button>
              ) : null}
              <button type="button" onClick={() => unfollow(a.id)} aria-label={`Unfollow ${a.name}`} className="btn btn-danger -mr-2 shrink-0 px-3">
                Unfollow
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
