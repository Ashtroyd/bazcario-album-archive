"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { dismissSentAlbum, restoreSentAlbum, saveSentAlbum } from "@/app/actions/album-sends";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import type { SentItem } from "@/lib/album-sends";
import { cn } from "@/lib/utils";

type Item = SentItem & { ago: string };

const NONE: ReadonlySet<string> = new Set();
const senderName = (item: Item) => item.sender.name ?? "A friend";

/** Albums friends have sent: open, save for later, or dismiss with Undo. */
export function SentAlbums({ items, empty }: { items: Item[]; /** Shown when there are none. */ empty: ReactNode }) {
  const [shown, leave] = useOptimistic(items, (list, id: string) => list.filter((item) => item.id !== id));
  /** Albums on their way into the queue; two friends may have sent the same one. */
  const [saving, startSaving] = useOptimistic(NONE, (ids, id: string) => new Set([...ids, id]));
  /** Opening this page marks everything as seen, so a refresh would clear the dots mid-visit. */
  const [fresh, setFresh] = useState(NONE);
  const [done, setDone] = useState<Item | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<{ id: string; text: string } | null>(null);
  const [, startTransition] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  /** The item Undo is putting back, and the one just saved, until they're there to take the focus. */
  const undoing = useRef<string | null>(null);
  const saved = useRef<string | null>(null);

  const arrived = items.filter((item) => item.unread && !fresh.has(item.id));
  if (arrived.length > 0) setFresh(new Set([...fresh, ...arrived.map((item) => item.id)]));

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 6000);
    return () => window.clearTimeout(timer);
  }, [done]);

  const row = (id: string) => root.current!.querySelector<HTMLElement>(`li[data-send="${id}"]`);

  // Undo and Save for Later go once they've worked, so keyboard focus moves to what replaced them.
  useEffect(() => {
    const now = document.activeElement;
    const adrift = now === document.body || now?.closest(".rating-save-toast");
    const back = undoing.current && row(undoing.current);
    if (back) {
      undoing.current = null;
      if (adrift) back.querySelector<HTMLElement>("[data-dismiss]")?.focus();
    }
    const state = saved.current && row(saved.current)?.querySelector<HTMLElement>("[data-state]");
    if (state) {
      saved.current = null;
      if (adrift) state.focus();
    }
  }, [items]);

  function dismiss(item: Item) {
    const buttons = [...root.current!.querySelectorAll<HTMLElement>("[data-dismiss]")];
    const at = shown.findIndex((other) => other.id === item.id);
    (buttons[at + 1] ?? buttons[at - 1] ?? root.current!).focus({ preventScroll: true });
    setError(null);
    undoing.current = null;
    startTransition(async () => {
      leave(item.id);
      const result = await dismissSentAlbum(item.id).catch(() => ({ ok: false as const, error: "This wasn’t dismissed. Check your connection and try again." }));
      if (result.ok) setDone(item);
      else setError(result.error);
    });
  }

  function undo(item: Item) {
    setError(null);
    undoing.current = item.id;
    startTransition(async () => {
      const result = await restoreSentAlbum(item.id).catch(() => ({ ok: false as const, error: "This wasn’t brought back. Check your connection and try again." }));
      if (result.ok) setDone(null);
      else {
        undoing.current = null;
        setError(result.error);
      }
    });
  }

  function save(item: Item) {
    if (saving.has(item.album.id)) return;
    setSaveError(null);
    saved.current = item.id;
    startTransition(async () => {
      startSaving(item.album.id);
      const result = await saveSentAlbum(item.album.id).catch(() => ({ ok: false as const, error: "Your queue wasn’t updated. Check your connection and try again." }));
      if (!result.ok) {
        saved.current = null;
        setSaveError({ id: item.id, text: result.error });
      }
    });
  }

  function state(item: Item) {
    const { mine } = item;
    if (mine.kind === "none") {
      const pending = saving.has(item.album.id);
      return (
        <button type="button" aria-disabled={pending} onClick={() => save(item)} className="btn btn-outline aria-disabled:cursor-not-allowed aria-disabled:opacity-50">
          <span>{pending ? "Saving…" : "Save for Later"}<span className="sr-only">: {item.album.title}</span></span>
        </button>
      );
    }
    return (
      <p data-state tabIndex={-1} className={cn("flex min-h-11 items-center rounded-full text-sm focus-visible:outline-offset-2 dense:min-h-9", mine.kind === "rated" ? "text-sage" : "text-muted")}>
        {mine.kind === "rated" ? "Rated" : mine.kind === "queued" ? "In Your Queue" : `Still scoring · ${mine.rated} of ${mine.total}`}
      </p>
    );
  }

  return (
    // With nothing to show it's only here for Undo, so it takes no room.
    <div ref={root} tabIndex={-1} className={cn("outline-none", shown.length === 0 && !error && "mb-0!")}>
      {error ? <p role="alert" className="notice mb-4" data-tone="bad">{error}</p> : null}
      {shown.length === 0 ? empty : (
        <section aria-labelledby="sent-to-you">
          <h2 id="sent-to-you" className="mb-3 section-title">Sent to You</h2>
          <ul className="list-group [--row-inset:calc(1rem+min(4.75rem,76px))]">
            {shown.map((item) => (
              <li key={item.id} data-send={item.id} className="px-4 py-3">
                <div className="flex flex-col sm:flex-row sm:items-center">
                  <Link href={`/album/${item.album.id}`} className="group flex min-w-0 flex-1 gap-[min(0.75rem,12px)] rounded-thumb active:opacity-60">
                    <span className="relative shrink-0 self-start">
                      {item.unread || fresh.has(item.id) ? <span className="absolute top-1/2 -left-3 size-2 -translate-y-1/2 rounded-full bg-accent"><span className="sr-only">New.</span></span> : null}
                      <CoverImage url={item.album.cover} alt="" className="size-[min(4rem,64px)]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start gap-1.5 text-sm text-muted">
                        <span aria-hidden="true" className="shrink-0"><Avatar url={item.sender.avatar} name={item.sender.name} size={20} /></span>
                        <span className="min-w-0 wrap-anywhere"><span className="font-semibold text-ink">{senderName(item)}</span> sent you</span>
                      </span>{" "}
                      <span className="album-name mt-0.5 line-clamp-2 text-base wrap-anywhere group-hover:underline" title={item.album.title}>{item.album.title}</span>{" "}
                      <span className="block truncate text-sm text-muted">{item.album.artist}</span>{" "}
                      {item.note ? <span className="mt-1 block text-sm wrap-anywhere text-body">&ldquo;{item.note}&rdquo;</span> : null}{" "}
                      <span className="mt-0.5 block text-xs text-muted">{item.ago}</span>
                    </span>
                  </Link>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-[min(4.75rem,76px)] max-[22.4rem]:pl-0 sm:mt-0 sm:shrink-0 sm:pl-3">
                    {state(item)}
                    <button
                      type="button"
                      data-dismiss
                      aria-label={`Dismiss ${item.album.title} from ${senderName(item)}`}
                      onClick={() => dismiss(item)}
                      className="btn btn-ghost px-3 sm:-mr-3"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
                {saveError?.id === item.id ? <p role="alert" className="mt-1 pl-[min(4.75rem,76px)] text-xs max-[22.4rem]:pl-0 text-danger">{saveError.text}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p role="status" className="sr-only">{done ? `${done.album.title}: Dismissed` : ""}</p>
      {done ? (
        <div className="rating-save-toast fixed right-4 left-4 z-50 flex items-center gap-3 bg-ink py-2 pr-2 pl-4 text-paper shadow-(--shadow-lifted) sm:right-6 sm:left-auto sm:w-96">
          <span aria-hidden className="min-w-0 flex-1 truncate text-sm font-medium">Dismissed</span>
          <button type="button" onClick={() => undo(done)} className="btn shrink-0 bg-paper/15 text-paper hover:bg-paper/25">Undo</button>
        </div>
      ) : null}
    </div>
  );
}
