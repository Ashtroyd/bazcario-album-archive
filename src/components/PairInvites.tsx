"use client";

import Link from "next/link";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { NewDot } from "@/components/NewDot";
import { PAIR_NAME, PairActions, PairProblem, usePairActions } from "@/components/PairActions";
import type { PairingItem } from "@/lib/rate-together";
import { SEEN, TERMS, updateText } from "@/lib/rate-together-text";

const updates = () => document.getElementById("updates");

/** Invites to rate an album together that need your answer. Render it even when empty: it says what an answer did. */
export function PairInvites({ items }: { items: (PairingItem & { ago: string })[] }) {
  const { busy, rowError, error, said, run } = usePairActions(items, updates);

  return (
    <div className={items.length === 0 && !error ? "mb-0!" : undefined}>
      <p role="status" className="sr-only">{said}</p>
      {error ? <PairProblem failure={error} className={items.length > 0 ? "mb-3" : ""} /> : null}
      {items.length > 0 ? (
        <section>
          <h2 className="mb-3 section-title">Invites to Rate Together</h2>
          <ul className="list-group [--row-inset:4.5rem]">
            {items.map((item) => {
              const { before, after } = updateText(item);
              return (
                <li key={item.id} data-pair={item.id} className="px-4 py-3">
                  <Link href={`/album/${item.album.id}`} className="group flex flex-wrap items-center gap-3 active:opacity-60">
                    <span className="relative shrink-0">
                      <NewDot unread={item.unread} />
                      <Avatar url={item.friend.avatar} name={item.friend.name} size={44} />
                    </span>
                    <span className="min-w-20 flex-1 wrap-anywhere">
                      <span {...PAIR_NAME} className="block text-sm text-ink outline-offset-2">
                        {before} <span className="font-semibold group-hover:underline">{item.album.title}</span> {after}
                      </span>
                      <span className="block text-xs text-muted">{item.ago}</span>
                    </span>
                    {item.album.cover ? <CoverImage url={item.album.cover} alt="" className="size-11 shrink-0" /> : null}
                  </Link>
                  <p className="mt-2 max-w-prose text-sm text-body">{TERMS}{item.alreadyScored ? ` ${SEEN}` : ""}</p>
                  <div className="mt-2 flex"><PairActions pairing={item} actions={["decline", "accept"]} busy={busy} run={run} /></div>
                  {rowError?.id === item.id ? <PairProblem failure={rowError} className="mt-2" /> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
