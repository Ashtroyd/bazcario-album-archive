"use client";

import { useMemo } from "react";
import { Avatar } from "@/components/Avatar";
import { PAIR_NAME, PairActions, PairProblem, usePairActions } from "@/components/PairActions";
import type { Pairing } from "@/lib/rate-together";
import { pairRow, pairRows, SEEN, TERMS } from "@/lib/rate-together-text";

const tracks = () => document.getElementById("tracks");

/** Who you're rating this album with, above the tracks. Someone whose scores are hidden is only named here. */
export function PairRows({ pairings }: { pairings: Pairing[] }) {
  const rows = useMemo(() => pairRows(pairings), [pairings]);
  const { busy, rowError, error, said, run } = usePairActions(rows, tracks);

  return (
    // Always here, so what just happened is read out even when the last row goes.
    <>
      <p role="status" className="sr-only">{said}</p>
      {error ? <PairProblem failure={error} /> : null}
      {rows.length > 0 ? (
        <div>
          <ul aria-label="Rating together" className="list-group [--row-inset:4rem]">
            {rows.map((pairing) => {
              const { line, status, actions } = pairRow(pairing);
              const incoming = pairing.status === "pending" && !pairing.invitedByMe;
              return (
                <li key={pairing.id} data-pair={pairing.id}>
                  <div className="list-row flex-wrap">
                    <span aria-hidden="true" className="shrink-0"><Avatar url={pairing.friend.avatar} name={pairing.friend.name} size={36} /></span>
                    <span className="min-w-20 flex-1 wrap-anywhere">
                      <span {...PAIR_NAME} className="block font-medium outline-offset-2">{line}</span>
                      {status ? <span className="block text-xs text-muted">{status}</span> : null}
                    </span>
                    {/* On a line of its own, so the words don't squeeze in beside the buttons. */}
                    {incoming ? <div className="basis-full"><p className="max-w-prose text-sm text-body">{TERMS}{pairing.alreadyScored ? ` ${SEEN}` : ""}</p></div> : null}
                    {actions.length > 0 ? <PairActions pairing={pairing} actions={actions} busy={busy} run={run} /> : null}
                  </div>
                  {rowError?.id === pairing.id ? <PairProblem failure={rowError} className="mx-4 mb-3" /> : null}
                </li>
              );
            })}
          </ul>
          {rows.some((p) => p.status === "scoring") ? <p className="form-foot">Hidden until you both finish.</p> : null}
        </div>
      ) : null}
    </>
  );
}
