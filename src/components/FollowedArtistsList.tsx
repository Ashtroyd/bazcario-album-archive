"use client";

import { useOptimistic, useTransition } from "react";
import { setArtistReview, unfollowArtist } from "@/app/actions/artists";
import type { FollowSource } from "@/lib/types";

export type FollowedArtistRow = { id: string; name: string; source: FollowSource };

export function FollowedArtistsList({ artists }: { artists: FollowedArtistRow[] }) {
  const [optimisticArtists, removeOptimistic] = useOptimistic(
    artists,
    (state, id: string) => state.filter((a) => a.id !== id),
  );
  const [, startTransition] = useTransition();

  function reviewAgain(id: string) {
    startTransition(async () => {
      await setArtistReview(id, "spotify");
    });
  }

  function unfollow(id: string) {
    startTransition(async () => {
      removeOptimistic(id);
      const fd = new FormData();
      fd.set("id", id);
      await unfollowArtist(fd);
    });
  }

  return (
    <section>
      <h2 className="mb-3 section-title">
        Following {optimisticArtists.length > 0 ? <span className="text-base font-normal tracking-normal text-muted">{optimisticArtists.length}</span> : null}
      </h2>
      {optimisticArtists.length === 0 ? (
        <p className="card text-sm text-muted">Nobody yet. Search above to add an artist.</p>
      ) : (
        <ul className="list-group">
          {optimisticArtists.map((a) => (
            <li key={a.id} className="list-row dense:py-1">
              <span className="min-w-0 flex-1">
                <span className="block wrap-anywhere">{a.name}</span>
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
