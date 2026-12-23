"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from "react";
import { loadSendFriends, sendAlbum, takeBackAlbum } from "@/app/actions/album-sends";
import { Avatar } from "@/components/Avatar";
import { IconUsers, IconX } from "@/components/icons";
import { SEND_NOTE_MAX, type SendFriend } from "@/lib/album-sends";
import { useBackToClose } from "./useBackToClose";
import { useAboveKeyboard, usePullToClose } from "./useSheetTouch";

/** Another tab may have sent it already, so fewer can go than were ticked. */
function sentMessage(chosen: SendFriend[], sent: number) {
  if (sent === 0) return chosen.length === 1 ? `${chosen[0].name} already has this` : "They already have this";
  if (sent < chosen.length) return `Sent to ${sent} ${sent === 1 ? "friend" : "friends"}. The rest already had it.`;
  return chosen.length === 1 ? `Sent to ${chosen[0].name}` : `Sent to ${sent} friends`;
}

/**
 * Picks friends to send this album to. Ticks and the note survive closing it.
 * Mount it when it's first opened: after a reload with a sheet open, every mounted
 * useBackToClose goes Back once, and two of them would leave the album.
 */
export function SendSheet({ open, album, onClose, onToast, returnFocus }: {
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
  /** Goes up with each load and each change, so an answer from before a change is dropped. */
  const version = useRef(0);
  /** The friend just taken back, until their checkbox is there to take the focus. */
  const takenBack = useRef<string | null>(null);
  const leftId = useId();

  const [friends, setFriends] = useState<SendFriend[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [note, setNote] = useState("");
  const [typing, setTyping] = useState(false);
  const [busy, setBusy] = useState<"sending" | "taking" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const mine = ++version.current;
    return loadSendFriends(album.id).catch(() => ({ ok: false as const })).then((result) => {
      if (mine !== version.current) return;
      if (result.ok) setFriends(result.friends);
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
    const box = takenBack.current ? sheet.current!.querySelector<HTMLElement>(`input[value="${takenBack.current}"]`) : null;
    if (box) {
      takenBack.current = null;
      box.focus();
    } else if (document.activeElement === document.body || document.activeElement === dialog.current) {
      heading.current!.focus({ preventScroll: true });
    }
  }, [friends, failed]);

  function close() {
    if (!open) return;
    setError(null);
    if (!friends) setFailed(false);
    onClose();
  }
  useBackToClose(open, close);
  const pull = usePullToClose(sheet, close);
  useAboveKeyboard(sheet, open && typing);

  const chosen = (friends ?? []).filter((friend) => !friend.sent && picked.has(friend.id));
  const canSend = friends?.some((friend) => !friend.sent) ?? false;

  const nearLimit = note.length >= SEND_NOTE_MAX - 40;

  function pick(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
  }

  /** In the sheet, or in the page's message if it has been closed meanwhile. */
  function problem(text: string) {
    if (isOpen.current) setError(text);
    else onToast(text);
  }

  async function send() {
    if (busy || chosen.length === 0) return;
    const ids = chosen.map((friend) => friend.id);
    setBusy("sending");
    setError(null);
    const result = await sendAlbum(album.id, ids, note).catch(() => ({ ok: false as const, error: "Nothing was sent. Check your connection and try again.", reason: "other" as const }));
    if (result.ok) {
      version.current++;
      setFriends((list) => list && list.map((friend) => (ids.includes(friend.id) ? { ...friend, sent: true } : friend)));
      setPicked(new Set());
      setNote("");
      onClose();
      onToast(sentMessage(chosen, result.sent));
    } else {
      problem(result.error);
      // The list no longer has whoever left; everyone else stays ticked.
      if (result.reason === "not_friends") await load();
    }
    setBusy(null);
  }

  async function takeBack(friend: SendFriend) {
    if (busy || !confirm(`Take ${album.title} back from ${friend.name}? You can send it again.`)) return;
    setBusy("taking");
    setError(null);
    const result = await takeBackAlbum(album.id, friend.id).catch(() => ({ ok: false as const, error: "This wasn’t taken back. Check your connection and try again." }));
    if (result.ok) {
      version.current++;
      takenBack.current = friend.id;
      setFriends((list) => list && list.map((f) => (f.id === friend.id ? { ...f, sent: false } : f)));
      pick(friend.id, false);
    } else problem(result.error);
    setBusy(null);
  }

  const notice = error ? <p role="alert" className="notice mb-3" data-tone="bad">{error}</p> : null;

  return (
    <dialog
      ref={dialog}
      aria-label={`Send ${album.title} to a friend`}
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
              <h2 ref={heading} tabIndex={-1} className="text-base font-semibold outline-none">Send to a Friend</h2>
              <p className="truncate text-sm text-muted">{album.title}</p>
            </div>
          </div>
        </div>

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
        ) : friends.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            {notice}
            {/* Not the accent: on an album page that's the cover's colour. */}
            <IconUsers size={34} className="mb-2 text-muted" />
            <h3 className="text-lg font-semibold text-ink">No Friends Yet</h3>
            <p className="text-sm text-muted">Add a friend to send them albums.</p>
            {/* Only navigates: closing the sheet as well would race its own Back. */}
            <Link href="/friends#find-friends" className="btn btn-primary mt-4">Find Friends</Link>
          </div>
        ) : (
          <>
            <ul aria-label="Friends" className="list-group mt-2 bg-ivory [--row-inset:4rem]">
              {friends.map((friend) => {
                const who = (
                  <>
                    <span aria-hidden="true" className="shrink-0"><Avatar url={friend.avatar} name={friend.name} size={36} /></span>
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      {friend.name}
                      {friend.sent ? <span className="block text-xs text-muted">Sent</span> : null}
                    </span>
                  </>
                );
                return (
                  <li key={friend.id}>
                    {friend.sent ? (
                      <div className="list-row">
                        {who}
                        <button
                          type="button"
                          aria-label={`Take back from ${friend.name}`}
                          aria-disabled={busy != null}
                          onClick={() => takeBack(friend)}
                          className="btn btn-ghost -mr-3 shrink-0 px-3 hover:bg-surface aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
                        >
                          Take Back
                        </button>
                      </div>
                    ) : (
                      <label className="list-row cursor-pointer">
                        {who}
                        <input
                          type="checkbox"
                          value={friend.id}
                          checked={picked.has(friend.id)}
                          disabled={busy === "sending"}
                          onChange={(e) => pick(friend.id, e.target.checked)}
                          className="tick"
                        />
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
            {canSend ? (
              <div className="send-foot">
                <div className="mb-3">
                  <div className="list-group bg-ivory">
                    <textarea
                      rows={2}
                      maxLength={SEND_NOTE_MAX}
                      value={note}
                      readOnly={busy === "sending"}
                      placeholder="Note (Optional)"
                      aria-label="Note (Optional)"
                      aria-describedby={nearLimit ? leftId : undefined}
                      onChange={(e) => setNote(e.target.value)}
                      onFocus={() => setTyping(true)}
                      onBlur={() => setTyping(false)}
                      className="form-area max-h-28 min-h-[4.5rem] dense:min-h-16"
                    />
                  </div>
                  {nearLimit ? <p id={leftId} className="form-foot text-right tabular-nums">{SEND_NOTE_MAX - note.length} left</p> : null}
                </div>
                {notice}
                <button
                  type="button"
                  disabled={chosen.length === 0}
                  aria-disabled={busy != null || undefined}
                  aria-busy={busy === "sending" || undefined}
                  onClick={send}
                  className="btn btn-primary btn-lg w-full aria-disabled:cursor-not-allowed aria-disabled:bg-ivory aria-disabled:text-muted"
                >
                  {chosen.length > 1 ? `Send to ${chosen.length} Friends` : "Send"}
                </button>
              </div>
            ) : notice ? <div className="mt-4">{notice}</div> : null}
          </>
        )}
      </div>
    </dialog>
  );
}
