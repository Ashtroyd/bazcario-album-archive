"use client";

import { useEffect, useRef, useState, useTransition, type ChangeEvent } from "react";
import { createPortal } from "react-dom";
import { deleteAlbum, updateAlbumCover } from "@/app/actions/albums";
import { RateTogetherSheet } from "@/components/album/RateTogetherSheet";
import { SendSheet } from "@/components/album/SendSheet";
import {
  IconEllipsis,
  IconSend,
  IconShare,
  IconImage,
  IconTrash,
  IconUsers,
} from "@/components/icons";
import { PopupMenu } from "@/components/ui/PopupMenu";
import { lostConnection } from "@/lib/lostConnection";

/**
 * Quiet "⋯" menu for album actions (Send / Rate together / Share card / Change cover / Delete),
 * keeping destructive actions out of the hero per platform conventions.
 */
export function AlbumActionsMenu({
  albumId,
  title,
  isOwner,
  canRateTogether,
}: {
  albumId: string;
  title: string;
  isOwner: boolean;
  /** False for an album without tracks, or before the database has Rate Together. */
  canRateTogether: boolean;
}) {
  const [busy, setBusy] = useState(false);
  /** Null until the send sheet is first opened: see SendSheet. */
  const [sending, setSending] = useState<boolean | null>(null);
  const [pairing, setPairing] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function shareCard() {
    setBusy(true);
    try {
      const res = await fetch(`/album/${albumId}/card`);
      const blob = await res.blob();
      const file = new File([blob], `${title}-rating.png`, {
        type: "image/png",
      });
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav.canShare && nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: `${title} — my rating` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${title}-rating.png`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch {
      /* user cancelled or share failed — no-op */
    } finally {
      setBusy(false);
    }
  }

  function changeCover(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Emptied, so the same picture can be chosen again.
    e.target.value = "";
    if (!file) return;
    const data = new FormData();
    data.set("album_id", albumId);
    data.set("cover_file", file);
    startTransition(async () => {
      const failed = await updateAlbumCover(data).catch(lostConnection("The cover wasn’t changed."));
      if (failed) setToast({ text: failed.error });
    });
  }

  function remove() {
    if (!confirm("Delete this album for everyone? This cannot be undone.")) return;
    const data = new FormData();
    data.set("id", albumId);
    startTransition(async () => {
      const failed = await deleteAlbum(data).then(() => null, lostConnection("The album wasn’t deleted."));
      if (failed) setToast({ text: failed.error });
    });
  }

  return (
    <>
      <PopupMenu label="Album actions" name="Album actions" button={<IconEllipsis size={22} />} className="btn-round" triggerRef={buttonRef}>
        <button type="button" onClick={() => setSending(true)} className="menu-item">
          <IconSend size={20} className="shrink-0" />
          Send to a Friend
        </button>
        {canRateTogether ? (
          <button type="button" onClick={() => setPairing(true)} className="menu-item">
            <IconUsers size={20} className="shrink-0" />
            Rate Together
          </button>
        ) : null}
        <button type="button" onClick={shareCard} disabled={busy} className="menu-item">
          <IconShare size={20} className="shrink-0" />
          {busy ? "Preparing…" : "Share Card"}
        </button>
        {isOwner ? (
          <>
            <button type="button" onClick={() => fileRef.current?.click()} className="menu-item">
              <IconImage size={20} className="shrink-0" />
              Change Cover
            </button>
            <div className="menu-line" />
            <button type="button" onClick={remove} disabled={pending} className="menu-item text-danger">
              <IconTrash size={20} className="shrink-0" />
              Delete Album
            </button>
          </>
        ) : null}
      </PopupMenu>

      {sending != null ? (
        <SendSheet
          open={sending}
          album={{ id: albumId, title }}
          onClose={() => setSending(false)}
          onToast={(text) => setToast({ text })}
          returnFocus={buttonRef}
        />
      ) : null}
      {pairing != null ? (
        <RateTogetherSheet
          open={pairing}
          album={{ id: albumId, title }}
          onClose={() => setPairing(false)}
          onToast={(text) => setToast({ text })}
          returnFocus={buttonRef}
        />
      ) : null}
      <p role="status" className="sr-only">{toast?.text}</p>
      {toast ? createPortal(
        <div
          aria-hidden="true"
          className="rating-save-toast fixed right-4 left-4 z-50 flex min-h-[3.75rem] items-center bg-ink px-4 py-2 text-paper shadow-(--shadow-lifted) sm:right-6 sm:left-auto sm:w-96"
        >
          <span className="min-w-0 flex-1 text-sm font-medium wrap-anywhere">{toast.text}</span>
        </div>,
        document.body,
      ) : null}

      {isOwner ? <input ref={fileRef} type="file" accept="image/*" aria-label="Choose a cover" className="hidden" onChange={changeCover} /> : null}
    </>
  );
}
