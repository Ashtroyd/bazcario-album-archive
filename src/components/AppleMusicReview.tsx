"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { confirmAppleArtist, setArtistReview } from "@/app/actions/artists";
import type { AppleArtist, ArtistMatch } from "@/lib/appleMusic";
import { lostConnection } from "@/lib/lostConnection";

export type ReviewItem = {
  followId: string;
  name: string;
  /** null when Apple Music couldn't be reached. */
  match: ArtistMatch | null;
};

function ArtistLink({ artist }: { artist: AppleArtist }) {
  return (
    <span className="min-w-0">
      <span className="font-medium text-ink">{artist.name}</span>
      {artist.genre ? <span className="text-muted">, {artist.genre}</span> : null}
      {artist.url ? (
        <>
          {" "}
          <a href={artist.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm text-accent-ink hover:underline dense:min-h-6">
            View on Apple Music
          </a>
        </>
      ) : null}
    </span>
  );
}

function ReviewRow({ item, onDone }: { item: ReviewItem; onDone: (id: string) => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const candidates = item.match?.candidates ?? [];
  const [choice, setChoice] = useState<string>(candidates[0]?.id ?? "");

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action().catch(lostConnection("Couldn’t update that artist."));
      if (result.ok) onDone(item.followId);
      else setError(result.error);
    });
  }

  const keep = () => run(() => setArtistReview(item.followId, "spotify_kept"));
  const use = (id: string) => run(() => confirmAppleArtist(item.followId, id));

  return (
    <li className="space-y-2 px-4 py-3 text-sm">
      <p>
        <span className="text-base font-semibold text-ink">{item.name}</span>{" "}
        <span className="block text-sm text-muted">
          {item.match === null
            ? "Couldn't reach Apple Music, try again later"
            : item.match.status === "matched"
              ? "Found on Apple Music"
              : item.match.status === "unsure"
                ? "Several possible matches"
                : "Not found on Apple Music"}
        </span>
      </p>

      {item.match?.status === "matched" && candidates[0] ? (
        <p className="text-sm">
          <ArtistLink artist={candidates[0]} />
        </p>
      ) : null}

      {item.match?.status === "unsure" ? (
        <fieldset className="space-y-1">
          <legend className="sr-only">Choose the right artist for {item.name}</legend>
          {candidates.map((c) => (
            <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-field px-2 hover:bg-ivory">
              <input
                type="radio"
                name={`apple-${item.followId}`}
                value={c.id}
                checked={choice === c.id}
                onChange={() => setChoice(c.id)}
              />
              <ArtistLink artist={c} />
            </label>
          ))}
        </fieldset>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        {item.match?.status === "matched" && candidates[0] ? (
          <button type="button" disabled={pending} onClick={() => use(candidates[0].id)} className="btn btn-outline">
            Use Apple Music
          </button>
        ) : null}
        {item.match?.status === "unsure" && choice ? (
          <button type="button" disabled={pending} onClick={() => use(choice)} className="btn btn-outline">
            Use Selected
          </button>
        ) : null}
        {item.match !== null ? (
          <button type="button" disabled={pending} onClick={keep} className="btn btn-ghost">
            {item.match.status === "not_found"
              ? "Keep on Spotify"
              : item.match.status === "matched"
                ? "Not this one, keep Spotify"
                : "None of these, keep Spotify"}
          </button>
        ) : null}
        {pending ? <span className="text-xs text-muted">Saving…</span> : null}
        {error ? <span role="status" className="text-sm text-danger">{error}</span> : null}
      </div>
    </li>
  );
}

/** Lets the user move Spotify follows to Apple Music, confirming each match first. */
export function AppleMusicReview({ items }: { items: ReviewItem[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const open = items.filter((i) => !done.has(i.followId));
  const matched = open.filter((i) => i.match?.status === "matched" && i.match.candidates[0]);
  if (open.length === 0) return null;

  function markDone(id: string) {
    setDone((prev) => new Set(prev).add(id));
    router.refresh();
  }

  function confirmAll() {
    setError(null);
    startTransition(async () => {
      let failed = 0;
      for (const item of matched) {
        const result = await confirmAppleArtist(item.followId, item.match!.candidates[0].id).catch(lostConnection(""));
        if (result.ok) setDone((prev) => new Set(prev).add(item.followId));
        else failed += 1;
      }
      if (failed > 0) setError(`${failed} couldn't be saved. Try again.`);
      router.refresh();
    });
  }

  return (
    <section className="space-y-2.5" aria-labelledby="apple-review-heading">
      <div className="px-1">
        <h2 id="apple-review-heading" className="section-title">
          Move Artists to Apple Music ({open.length})
        </h2>
        <p className="mt-0.5 text-sm text-muted">
          New releases now come from Apple Music. Check each match below. Artists you keep on Spotify are still checked
          there.
        </p>
      </div>
      {matched.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={pending} onClick={confirmAll} className="btn btn-outline">
            {pending ? "Confirming…" : `Confirm All ${matched.length} Matches`}
          </button>
          {error ? <span role="status" className="text-sm text-danger">{error}</span> : null}
        </div>
      ) : null}
      <ul className="list-group">
        {open.map((item) => (
          <ReviewRow key={item.followId} item={item} onDone={markDone} />
        ))}
      </ul>
    </section>
  );
}
