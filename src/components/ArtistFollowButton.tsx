"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { followArtistByName, unfollowArtists } from "@/app/actions/artists";
import type { AppleArtist } from "@/lib/appleMusic";
import { lostConnection } from "@/lib/lostConnection";

type Ask = { choose: AppleArtist[] } | { error: string };

/**
 * Follow and Following, on an artist's page. The button changes once the page has the new
 * follow, so it never claims one that wasn't saved. If Apple Music has several artists by
 * the name, or none, a sheet asks.
 */
export function ArtistFollowButton({ name, followIds }: { name: string; followIds: string[] }) {
  const [busy, startTransition] = useTransition();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [said, setSaid] = useState("");
  const button = useRef<HTMLButtonElement>(null);
  const following = followIds.length > 0;

  // While the sheet is up the button can't take the focus, so wait until it has gone.
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current && !ask) button.current?.focus({ preventScroll: true });
    asked.current = ask != null;
  }, [ask]);

  function follow(appleArtistId?: string) {
    if (busy) return;
    setSaid("");
    startTransition(async () => {
      const result = await followArtistByName(name, appleArtistId).catch(lostConnection(`You’re not following ${name} yet.`));
      if (!result.ok) return setAsk({ error: result.error });
      if (result.choose) return setAsk({ choose: result.choose });
      setAsk(null);
      setSaid(`Following ${name}`);
    });
  }

  function unfollow() {
    if (busy) return;
    setSaid("");
    startTransition(async () => {
      const result = await unfollowArtists(followIds).catch(lostConnection(`You’re still following ${name}.`));
      if (!result.ok) return setAsk({ error: result.error });
      setSaid(`Unfollowed ${name}`);
    });
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-disabled={busy || undefined}
        aria-label={following ? `Following ${name}. Unfollow` : `Follow ${name}`}
        title={following ? "Unfollow" : undefined}
        onClick={() => (following ? unfollow() : follow())}
        className={`btn ${following ? "btn-outline" : "btn-primary"} shrink-0 aria-disabled:cursor-default`}
      >
        {following ? "Following" : "Follow"}
      </button>
      <span role="status" className="sr-only">{said}</span>
      {ask ? <AskSheet name={name} ask={ask} busy={busy} onPick={follow} onClose={() => setAsk(null)} /> : null}
    </>
  );
}

/** A native dialog, so the page behind is out of reach, Escape closes it and focus goes back to the button. */
function AskSheet({ name, ask, busy, onPick, onClose }: { name: string; ask: Ask; busy: boolean; onPick: (id: string) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const box = dialog.current!;
    if (!box.open) box.showModal();
    const root = document.documentElement;
    const { overflow } = root.style;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = overflow;
    };
  }, []);

  const choices = "choose" in ask ? ask.choose : [];
  const [title, text] =
    "error" in ask ? ["That Didn’t Work", ask.error]
    : choices.length > 0 ? ["Which Artist?", `Pick the ${name} you mean on Apple Music.`]
    : ["Not on Apple Music", `Nobody called ${name} came up. You can search under another name on the Releases page.`];

  return (
    <dialog
      ref={dialog}
      aria-labelledby="follow-title"
      aria-describedby="follow-text"
      onClose={onClose}
      // Only a press on the backdrop lands on the dialog itself.
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="sheet mx-auto mt-auto mb-2 max-h-[85dvh] w-[calc(100%-1rem)] max-w-md overflow-y-auto overscroll-contain text-ink transition duration-200 backdrop:bg-black/25 motion-reduce:transition-none lg:my-auto starting:translate-y-8 starting:opacity-0"
    >
      <div className="space-y-4 p-5">
        <div className="text-center">
          <h2 id="follow-title" className="text-base font-semibold">{title}</h2>
          <p id="follow-text" role={"error" in ask ? "alert" : undefined} className="mt-0.5 text-sm wrap-anywhere text-muted">{text}</p>
        </div>

        {choices.length > 0 ? (
          <ul className="list-group bg-ivory">
            {choices.map((artist) => (
              <li key={artist.id} className="list-row">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold wrap-anywhere">{artist.name}</span>
                  {artist.genre ? <span className="block text-sm text-muted">{artist.genre}</span> : null}
                  {artist.url ? (
                    <a href={artist.url} target="_blank" rel="noopener noreferrer" aria-label={`Check ${artist.name}${artist.genre ? `, ${artist.genre},` : ""} on Apple Music`} className="inline-flex min-h-11 items-center text-sm text-accent-ink hover:underline dense:min-h-6">
                      Check on Apple Music
                    </a>
                  ) : null}
                </span>
                <button
                  type="button"
                  aria-disabled={busy || undefined}
                  aria-label={`Follow ${artist.name}${artist.genre ? `, ${artist.genre}` : ""}`}
                  onClick={() => onPick(artist.id)}
                  className="btn btn-primary shrink-0"
                >
                  Follow
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-wrap justify-center gap-2">
          {"choose" in ask && choices.length === 0 ? <Link href="/activity?view=releases" className="btn btn-primary">Open Releases</Link> : null}
          <button type="button" onClick={() => dialog.current?.close()} className="btn btn-outline">{choices.length > 0 ? "None of These" : "Close"}</button>
        </div>
      </div>
    </dialog>
  );
}
