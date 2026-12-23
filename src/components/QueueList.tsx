"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useTransition, type ReactNode } from "react";
import { setListeningQueue } from "@/app/actions/listening-queue";
import { CoverImage } from "@/components/CoverImage";
import { IconEllipsis } from "@/components/icons";
import { PopupMenu } from "@/components/ui/PopupMenu";
import type { HubAlbum } from "@/lib/friends-hub";
import { QUEUE_LABELS, type QueueStatus } from "@/lib/listening-queue";

type Done = { album: HubAlbum; from: QueueStatus; text: string };

/** Saved albums, one per row. The row's menu moves it to the other list or takes it out, with Undo. */
export function QueueList({ stage, albums, empty }: { stage: QueueStatus; albums: HubAlbum[]; empty: ReactNode }) {
  const [shown, leave] = useOptimistic(albums, (list, id: string) => list.filter((album) => album.id !== id));
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  /** The album Undo is putting back, until its row is there to take the focus. */
  const undoing = useRef<string | null>(null);
  const other = stage === "want" ? "listening" : "want";

  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(null), 6000);
    return () => window.clearTimeout(timer);
  }, [done]);

  const rowButtons = () => [...root.current!.querySelectorAll<HTMLElement>("li button[aria-expanded]")];

  // The Undo button goes when it's done, so keyboard focus moves to the row it brought back.
  useEffect(() => {
    const at = albums.findIndex((album) => album.id === undoing.current);
    if (at < 0) return;
    undoing.current = null;
    const now = document.activeElement;
    if (now === document.body || now?.closest(".rating-save-toast")) rowButtons()[at]?.focus();
  }, [albums]);

  function save(album: HubAlbum, next: QueueStatus | null, after: Done | null) {
    setError(null);
    undoing.current = after ? null : album.id;
    startTransition(async () => {
      if (after) leave(album.id);
      // The action refreshes this page, so the lists and their counts follow.
      const result = await setListeningQueue(album.id, next).catch(() => ({ ok: false as const, error: "Your queue wasn’t updated. Try again." }));
      if (result.ok) setDone(after);
      else {
        undoing.current = null;
        setError(result.error);
      }
    });
  }

  function change(album: HubAlbum, next: QueueStatus | null) {
    // The row is about to go, so keyboard focus moves to its neighbour's menu.
    const buttons = rowButtons();
    const at = shown.findIndex((item) => item.id === album.id);
    (buttons[at + 1] ?? buttons[at - 1] ?? root.current!).focus({ preventScroll: true });
    save(album, next, { album, from: stage, text: next ? `Moved to ${QUEUE_LABELS[next]}` : "Removed from your queue" });
  }

  return (
    <div ref={root} tabIndex={-1} className="space-y-4 outline-none">
      {error ? <p role="alert" className="notice" data-tone="bad">{error}</p> : null}
      {shown.length === 0 ? empty : (
        // Not clipped, so a row's menu can reach past the list.
        <ul className="list-group overflow-visible [--row-inset:4.75rem]">
          {shown.map((album) => (
            <li key={album.id} className="flex items-center pr-2 transition-colors first:rounded-t-card last:rounded-b-card has-[a:hover]:bg-ivory">
              <Link href={`/album/${album.id}`} className="flex min-h-16 min-w-0 flex-1 flex-wrap items-center gap-x-3 rounded-[inherit] py-2 pl-4">
                <CoverImage url={album.cover_image_url} alt="" className="size-12 shrink-0" />
                <span className="min-w-20 flex-1">
                  <span className="album-name block truncate text-base lg:text-sm" title={album.title}>{album.title}</span>
                  <span className="block truncate text-sm text-muted lg:text-xs">{album.artist}</span>
                </span>
              </Link>
              <PopupMenu
                label={`Options for ${album.title}`}
                name={album.title}
                button={<IconEllipsis size={22} />}
                className="grid size-11 cursor-pointer place-items-center rounded-full text-muted transition-colors hover:bg-ivory aria-expanded:bg-ivory"
                menuClassName="w-max min-w-52 max-w-[calc(100vw-2*var(--gutter))]"
              >
                <button type="button" onClick={() => change(album, other)} className="menu-item">Move to {QUEUE_LABELS[other]}</button>
                <button type="button" onClick={() => change(album, null)} className="menu-item text-danger">Remove</button>
              </PopupMenu>
            </li>
          ))}
        </ul>
      )}

      <p role="status" className="sr-only">{done ? `${done.album.title}: ${done.text}` : ""}</p>
      {done ? (
        <div className="rating-save-toast fixed right-4 left-4 z-50 flex items-center gap-3 bg-ink py-2 pr-2 pl-4 text-paper shadow-(--shadow-lifted) sm:right-6 sm:left-auto sm:w-96">
          <span aria-hidden className="min-w-0 flex-1 truncate text-sm font-medium">{done.text}</span>
          <button type="button" onClick={() => save(done.album, done.from, null)} className="btn shrink-0 bg-paper/15 text-paper hover:bg-paper/25">Undo</button>
        </div>
      ) : null}
    </div>
  );
}
