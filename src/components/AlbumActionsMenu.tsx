"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { deleteAlbum, updateAlbumCover } from "@/app/actions/albums";
import { SendSheet } from "@/components/album/SendSheet";
import {
  IconEllipsis,
  IconSend,
  IconShare,
  IconImage,
  IconTrash,
} from "@/components/icons";

/**
 * Quiet "⋯" menu for album actions (Send / Share card / Change cover / Delete),
 * keeping destructive actions out of the hero per platform conventions.
 */
export function AlbumActionsMenu({
  albumId,
  title,
  isOwner,
}: {
  albumId: string;
  title: string;
  isOwner: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Null until the send sheet is first opened: see SendSheet. */
  const [sending, setSending] = useState<boolean | null>(null);
  const [toast, setToast] = useState<{ text: string } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const coverFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function shareCard() {
    setOpen(false);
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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        ref={buttonRef}
        aria-label="Album actions"
        aria-expanded={open}
        className="btn-round"
      >
        <IconEllipsis size={22} />
      </button>

      {open && (
        <div className="menu animate-account-menu-in absolute right-0 z-30 mt-2 w-56">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setSending(true);
            }}
            className="menu-item"
          >
            <IconSend size={20} />
            Send to a Friend
          </button>
          <button type="button" onClick={shareCard} disabled={busy} className="menu-item">
            <IconShare size={20} />
            {busy ? "Preparing…" : "Share Card"}
          </button>

          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="menu-item"
              >
                <IconImage size={20} />
                Change Cover
              </button>
              <div className="menu-line" />
              <form
                action={deleteAlbum}
                onSubmit={(e) => {
                  if (
                    !confirm(
                      "Delete this album for everyone? This cannot be undone.",
                    )
                  ) {
                    e.preventDefault();
                  }
                  setOpen(false);
                }}
              >
                <input type="hidden" name="id" value={albumId} />
                <button
                  type="submit"
                  className="menu-item text-danger"
                >
                  <IconTrash size={20} />
                  Delete Album
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {sending != null ? (
        <SendSheet
          open={sending}
          album={{ id: albumId, title }}
          onClose={() => setSending(false)}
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

      {/* Hidden cover-upload form, triggered from the menu. */}
      {isOwner && (
        <form ref={coverFormRef} action={updateAlbumCover} className="hidden">
          <input type="hidden" name="album_id" value={albumId} />
          <input
            ref={fileRef}
            type="file"
            name="cover_file"
            accept="image/*"
            onChange={() => {
              setOpen(false);
              coverFormRef.current?.requestSubmit();
            }}
          />
        </form>
      )}
    </div>
  );
}
