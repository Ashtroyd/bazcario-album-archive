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
    <section className="space-y-2">
      <h2 className="text-xs font-semibold tracking-wide text-muted uppercase">
        Following ({optimisticArtists.length})
      </h2>
      {optimisticArtists.length === 0 ? (
        <p className="text-sm text-muted">Not following any artists yet. Search above to add some.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {optimisticArtists.map((a) => (
            <span key={a.id} className="chip flex items-center gap-2">
              {a.name}
              {a.source !== "apple" ? (
                <span className="text-[10px] font-semibold tracking-wide text-muted uppercase" title="Releases are checked on Spotify">
                  Spotify
                </span>
              ) : null}
              {a.source === "spotify_kept" ? (
                <button
                  type="button"
                  onClick={() => reviewAgain(a.id)}
                  className="text-xs text-accent hover:underline"
                  aria-label={`Look for ${a.name} on Apple Music again`}
                >
                  Re-check
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => unfollow(a.id)}
                aria-label={`Unfollow ${a.name}`}
                className="text-muted hover:text-accent"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
