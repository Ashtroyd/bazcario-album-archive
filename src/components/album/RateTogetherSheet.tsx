"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { inviteToRateTogether, loadInviteFriends } from "@/app/actions/rate-together";
import { Avatar } from "@/components/Avatar";
import { IconLock, IconUsers, IconX } from "@/components/icons";
import { compareLink, PAIR_ACTIONS, PairProblem } from "@/components/PairActions";
import type { InviteFriend, RateTogetherReason } from "@/lib/rate-together";
import { failureText, INVITE_STATE, PAIR_DONE, SEEN, TERMS } from "@/lib/rate-together-text";
import { useBackToClose } from "./useBackToClose";
import { usePullToClose } from "./useSheetTouch";

const offline = () => ({ ok: false as const, reason: "other" as const });

/** Picks one friend to rate this album with. Built like SendSheet, and mounted when first opened for the same reason. */
export function RateTogetherSheet({ open, album, onClose, onToast, returnFocus }: {
  open: boolean;
  album: { id: string; title: string };
  onClose: () => void;
  /** Something to say once the sheet is out of the way. */
  onToast: (text: string) => void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const isOpen = useRef(open);
  /** Goes up with each load, so an answer from before a change is dropped. */
  const version = useRef(0);
  /** The friend whose row was just changed, until the new row is there to take the focus. */
  const changed = useRef<string | null>(null);

  const [friends, setFriends] = useState<InviteFriend[] | null>(null);
  const [youArePrivate, setYouArePrivate] = useState(false);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState<"inviting" | "changing" | null>(null);
  const [error, setError] = useState<{ text: string; compare: string | null } | null>(null);
  const [said, setSaid] = useState("");

  const load = useCallback(() => {
    const mine = ++version.current;
    return loadInviteFriends(album.id).catch(offline).then((result) => {
      if (mine !== version.current) return;
      if (result.ok) {
        setFriends(result.friends);
        setYouArePrivate(result.youArePrivate);
      }
      setFailed(!result.ok);
    });
  }, [album.id]);

  useEffect(() => {
    const el = dialog.current!;
    isOpen.current = open;
    if (open) {
      if (!el.open) el.showModal();
      sheet.current!.scrollTop = 0;
      heading.current!.focus({ preventScroll: true });
      load();
    } else {
      if (el.open) el.close();
      // The menu item that opened this has gone, so the browser can't do it.
      returnFocus.current?.focus({ preventScroll: true });
    }
  }, [open, load, returnFocus]);

  // Whatever had the focus may have gone with the last change.
  useEffect(() => {
    if (!isOpen.current) return;
    const id = changed.current;
    changed.current = null;
    const adrift = document.activeElement === document.body || document.activeElement === dialog.current;
    if (!adrift) return;
    const row = id ? sheet.current!.querySelector<HTMLElement>(`[data-friend="${id}"]`) : null;
    (row?.querySelector<HTMLElement>("input") ?? row?.querySelector<HTMLElement>("[data-name]") ?? heading.current!).focus({ preventScroll: true });
  }, [friends, failed]);

  function close() {
    if (!open) return;
    setError(null);
    setSaid("");
    if (!friends) setFailed(false);
    onClose();
  }
  useBackToClose(open, close);
  const pull = usePullToClose(sheet, close);

  const available = (friends ?? []).filter((f) => f.state.kind === "available");
  const chosen = available.find((f) => f.id === picked);
  const could = chosen ? [chosen] : (friends ?? []).filter((f) => f.state.kind === "available" || f.state.kind === "invited_you");
  const seen = could.length > 0 && could.every((f) => f.alreadyScored) ? <p className="mb-3 text-sm text-body">{SEEN}</p> : null;

  /** In the sheet, or in the page's message if it has been closed meanwhile. */
  function problem(action: "invite" | "accept" | "cancel", reason: RateTogetherReason, friend: InviteFriend) {
    const text = failureText(action, reason, friend.name);
    if (isOpen.current) setError(text ? { text, compare: compareLink(reason, album.id, friend.id) } : null);
    else if (text) onToast(text);
  }

  async function invite() {
    if (busy || !chosen) return;
    setBusy("inviting");
    setError(null);
    const result = await inviteToRateTogether(album.id, chosen.id).catch(offline);
    if (result.ok) {
      version.current++;
      setFriends((list) => list && list.map((f) => (f.id === chosen.id ? { ...f, state: { kind: "invited", pairingId: result.pairingId } } : f)));
      setPicked(null);
      onClose();
      onToast(`Invited ${chosen.name}`);
    } else {
      problem("invite", result.reason, chosen);
      // Something has changed since the list loaded.
      if (result.reason !== "other" && result.reason !== "limit") await load();
    }
    setBusy(null);
  }

  async function answer(action: "accept" | "cancel", friend: InviteFriend, pairingId: string) {
    if (busy) return;
    setBusy("changing");
    setError(null);
    setSaid("");
    const result = await PAIR_ACTIONS[action](pairingId).catch(offline);
    if (result.ok) setSaid(PAIR_DONE[action]);
    else problem(action, result.reason, friend);
    if (result.ok || result.reason !== "other") {
      changed.current = friend.id;
      await load();
    }
    setBusy(null);
  }

  const notice = error ? <PairProblem failure={error} className="mb-3" /> : null;

  function action(friend: InviteFriend): ReactNode {
    const { state } = friend;
    const style = "btn btn-ghost -mr-3 ml-auto shrink-0 px-3 hover:bg-surface";
    if (state.kind === "invited" || state.kind === "invited_you") {
      const cancel = state.kind === "invited";
      return (
        <button
          type="button"
          aria-label={cancel ? `Cancel Invite to ${friend.name}` : `Accept ${friend.name}’s invite`}
          aria-disabled={busy != null}
          onClick={() => answer(cancel ? "cancel" : "accept", friend, state.pairingId)}
          className={`${style} aria-disabled:cursor-not-allowed aria-disabled:opacity-50`}
        >
          {cancel ? "Cancel Invite" : "Accept"}
        </button>
      );
    }
    if (state.kind === "revealed" || state.kind === "both_finished") {
      // Only navigates: closing the sheet as well would race its own Back.
      return <Link href={`/album/${album.id}/compare/${friend.id}`} aria-label={`Compare with ${friend.name}`} className={style}>Compare</Link>;
    }
    return null;
  }

  return (
    <dialog
      ref={dialog}
      aria-label={`Rate ${album.title} together`}
      className="score-dialog"
      onCancel={(e) => {
        if (e.target !== dialog.current) return;
        e.preventDefault();
        close();
      }}
      // A browser may close it without asking, for example on a second Escape.
      onClose={(e) => e.target === dialog.current && close()}
      onClick={(e) => e.target === dialog.current && close()}
    >
      <div ref={sheet} className="sheet score-sheet send-sheet">
        <div className="score-head touch-none pb-2! lg:touch-auto" {...pull}>
          <span aria-hidden="true" className="mx-auto block h-[5px] w-9 rounded-full bg-muted opacity-50 lg:hidden" />
          <div className="mt-1.5 -mr-2 -ml-1 grid grid-cols-[min(2.75rem,56px)_minmax(0,1fr)_min(2.75rem,56px)] items-center gap-x-2 lg:mt-0">
            <button type="button" onClick={close} aria-label="Close" className="score-close">
              <IconX size={20} />
            </button>
            <div className="min-w-0 text-center">
              <h2 ref={heading} tabIndex={-1} className="text-base font-semibold outline-none">Rate Together</h2>
              <p className="truncate text-sm text-muted">{album.title}</p>
            </div>
          </div>
        </div>
        <p role="status" className="sr-only">{said}</p>

        {failed && !friends ? (
          <div className="mt-3 flex flex-col items-center gap-3">
            <p role="alert" className="notice w-full" data-tone="bad">Your friends couldn’t load.</p>
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                load();
              }}
              className="btn btn-outline"
            >
              Try Again
            </button>
          </div>
        ) : !friends ? (
          <>
            <p role="status" className="sr-only">Loading your friends</p>
            <div aria-hidden="true" className="list-group mt-2 bg-ivory [--row-inset:4rem]">
              {[0, 1, 2].map((row) => (
                <div key={row} className="list-row">
                  <span className="skeleton size-9 rounded-full" />
                  <span className="skeleton h-4 w-36 rounded-full" />
                </div>
              ))}
            </div>
          </>
        ) : youArePrivate || friends.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            {notice}
            {/* Not the accent: on an album page that's the cover's colour. */}
            {youArePrivate ? <IconLock size={34} className="mb-2 text-muted" /> : <IconUsers size={34} className="mb-2 text-muted" />}
            <h3 className="text-lg font-semibold text-ink">{youArePrivate ? "Your Ratings Are Private" : "No Friends Yet"}</h3>
            <p className="text-sm text-balance text-muted">
              {youArePrivate ? "To rate together, change who can see them in your profile." : "Add a friend to rate albums together."}
            </p>
            <Link href={youArePrivate ? "/profile" : "/friends#find-friends"} className="btn btn-primary mt-4">{youArePrivate ? "Open Profile" : "Find Friends"}</Link>
          </div>
        ) : (
          <>
            <p className="mt-1 text-sm text-body">{TERMS}</p>
            <fieldset className="mt-4 min-w-0">
              <legend className="sr-only">Choose a friend</legend>
              <ul className="list-group bg-ivory [--row-inset:4rem]">
                {friends.map((friend) => {
                  const { kind } = friend.state;
                  const who = (
                    <>
                      <span aria-hidden="true" className="shrink-0"><Avatar url={friend.avatar} name={friend.name} size={36} /></span>
                      <span data-name tabIndex={kind === "available" ? undefined : -1} className="min-w-20 flex-1 wrap-anywhere">
                        {friend.name}
                        {kind === "available" ? null : <span className="block text-xs text-muted">{INVITE_STATE[kind]}</span>}
                      </span>
                    </>
                  );
                  return (
                    <li key={friend.id} data-friend={friend.id}>
                      {kind === "available" ? (
                        <label className="list-row cursor-pointer flex-wrap">
                          {who}
                          <input
                            type="radio"
                            name="rate-together"
                            value={friend.id}
                            checked={picked === friend.id}
                            disabled={busy === "inviting"}
                            onChange={() => setPicked(friend.id)}
                            className="tick ml-auto"
                          />
                        </label>
                      ) : <div className="list-row flex-wrap">{who}{action(friend)}</div>}
                    </li>
                  );
                })}
              </ul>
            </fieldset>
            {available.length > 0 ? (
              <div className="send-foot">
                {seen}
                {notice}
                <button
                  type="button"
                  disabled={!chosen}
                  aria-disabled={busy != null || undefined}
                  aria-busy={busy === "inviting" || undefined}
                  onClick={invite}
                  className="btn btn-primary btn-lg w-full aria-disabled:cursor-not-allowed aria-disabled:bg-ivory aria-disabled:text-muted"
                >
                  Invite
                </button>
              </div>
            ) : seen || notice ? <div className="mt-4">{seen}{notice}</div> : null}
          </>
        )}
      </div>
    </dialog>
  );
}
