"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { acceptRateTogether, cancelRateTogether, declineRateTogether, leaveRateTogether } from "@/app/actions/rate-together";
import type { Pairing, PairingStatus, RateTogetherReason } from "@/lib/rate-together";
import { declineQuestion, failureText, leaveQuestion, PAIR_DONE, type PairAction } from "@/lib/rate-together-text";

export const PAIR_ACTIONS = { accept: acceptRateTogether, decline: declineRateTogether, cancel: cancelRateTogether, leave: leaveRateTogether };

/** Words for a pairing's row: `data-pair` is on the row, and this on its name, which takes the focus after an action. */
export const PAIR_NAME = { "data-pair-name": "", tabIndex: -1 };
const nameIn = (id: string) => document.querySelector<HTMLElement>(`[data-pair="${id}"] [data-pair-name]`);

export type PairFailure = { id: string; text: string; compare: string | null; inRow: boolean };
/** The invite is still there to try again, so the message stays with its buttons. */
const STILL_THERE: RateTogetherReason[] = ["other", "signed_out", "friend_is_private", "you_are_private"];
export const compareLink = (reason: RateTogetherReason, albumId: string, friendId: string) => (reason === "both_finished" ? `/album/${albumId}/compare/${friendId}` : null);

/** Why it didn't work, brought into view because the page may have moved. */
export function PairProblem({ failure, className = "" }: { failure: Pick<PairFailure, "text" | "compare">; className?: string }) {
  const box = useRef<HTMLParagraphElement>(null);
  // The page's scroll padding keeps it clear of the tab bar.
  // In braces: newer browsers return a promise here, which React would call as the clean-up.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, [failure]);
  return (
    <p ref={box} role="alert" className={`notice ${className}`} data-tone="bad">
      {failure.text}
      {failure.compare ? <> <Link href={failure.compare} className="font-semibold underline underline-offset-4">Compare</Link></> : null}
    </p>
  );
}

/**
 * Accept, decline, cancel and leave for a list of pairings. Nothing changes on the page until
 * the server answers, because hiding and showing scores is its decision alone.
 * `shown` is in the order on the page; `rest` takes the focus once the last row has gone.
 */
export function usePairActions(shown: Pairing[], rest: () => HTMLElement | null) {
  const [busy, startTransition] = useTransition();
  const [error, setError] = useState<PairFailure | null>(null);
  const [said, setSaid] = useState("");
  /** What was pressed, until the page has caught up. */
  const waiting = useRef<{ id: string; status: PairingStatus; next: string | undefined } | null>(null);

  // The button pressed goes with the change, so the focus moves to the row, or the one after it.
  useEffect(() => {
    const was = waiting.current;
    if (!was || shown.some((p) => p.id === was.id && p.status === was.status)) return;
    waiting.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    (nameIn(was.id) ?? (was.next ? nameIn(was.next) : null) ?? rest())?.focus({ preventScroll: true });
  }, [shown, rest]);

  function run(action: PairAction, pairing: Pairing) {
    if (busy) return;
    const { name } = pairing.friend;
    if (action === "leave" && !confirm(leaveQuestion(pairing, name))) return;
    if (action === "decline" && !confirm(declineQuestion(name))) return;
    const at = shown.findIndex((p) => p.id === pairing.id);
    waiting.current = { id: pairing.id, status: pairing.status, next: shown[at + 1]?.id };
    setError(null);
    setSaid("");
    startTransition(async () => {
      const result = await PAIR_ACTIONS[action](pairing.id).catch(() => ({ ok: false as const, reason: "other" as const }));
      if (result.ok) return setSaid(PAIR_DONE[action]);
      const text = failureText(action, result.reason, name);
      const inRow = STILL_THERE.includes(result.reason);
      // Otherwise the row is about to change or go.
      if (inRow) waiting.current = null;
      setError(text ? { id: pairing.id, text, inRow, compare: compareLink(result.reason, pairing.album.id, pairing.friend.id) } : null);
    });
  }

  const inRow = error?.inRow && shown.some((p) => p.id === error.id);
  /** `rowError` goes in its row. `error` goes above the list, where it outlasts a row that has gone. */
  return { busy, rowError: inRow ? error : null, error: inRow ? null : error, said, run };
}

const BUTTONS: Record<PairAction, { text: string; label: (name: string) => string }> = {
  accept: { text: "Accept", label: (name) => `Accept ${name}’s invite` },
  decline: { text: "Decline", label: (name) => `Decline ${name}’s invite` },
  cancel: { text: "Cancel Invite", label: (name) => `Cancel Invite to ${name}` },
  leave: { text: "Leave", label: (name) => `Leave, stop rating with ${name}` },
};

/** The buttons for one pairing. */
export function PairActions({ pairing, actions, busy, run }: {
  pairing: Pairing;
  actions: PairAction[];
  busy: boolean;
  run: (action: PairAction, pairing: Pairing) => void;
}) {
  return (
    <div className="-mr-2 ml-auto flex max-w-full flex-wrap justify-end gap-1">
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          aria-label={BUTTONS[action].label(pairing.friend.name)}
          aria-disabled={busy || undefined}
          onClick={() => run(action, pairing)}
          className={`btn ${action === "accept" ? "btn-primary mr-2" : `btn-ghost px-3 aria-disabled:opacity-50 ${action === "decline" ? "text-muted" : ""}`} aria-disabled:cursor-not-allowed`}
        >
          {BUTTONS[action].text}
        </button>
      ))}
    </div>
  );
}
