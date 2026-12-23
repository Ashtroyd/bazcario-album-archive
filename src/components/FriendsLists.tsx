"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { acceptFriend, removeFriend } from "@/app/actions/friends";
import { albumScore } from "@/components/AlbumScore";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import type { FriendInsight } from "@/lib/friends-hub";
import { lostConnection } from "@/lib/lostConnection";

export type ProfileLite = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  email: string | null;
};

export type FriendshipRow = {
  id: string;
  user_id: string;
  friend_id: string;
  status: "pending" | "accepted";
  created_at: string;
  requester: ProfileLite | null;
  recipient: ProfileLite | null;
};

type RemovalNotice = { row: FriendshipRow; label: string; index: number };

export function FriendsLists({ rows, meId, insights = {} }: { rows: FriendshipRow[]; meId: string; insights?: Record<string, FriendInsight> }) {
  const [visibleRows, setVisibleRows] = useState(rows);
  const [notice, setNotice] = useState<RemovalNotice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const removalTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const [previousRows, setPreviousRows] = useState(rows);
  if (rows !== previousRows) {
    setPreviousRows(rows);
    setVisibleRows(rows.filter((row) => row.id !== notice?.row.id));
  }

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  const accepted = visibleRows.filter((row) => row.status === "accepted");
  const incoming = visibleRows.filter((row) => row.status === "pending" && row.friend_id === meId);
  const outgoing = visibleRows.filter((row) => row.status === "pending" && row.user_id === meId);
  const other = (row: FriendshipRow) => row.user_id === meId ? row.recipient : row.requester;

  function accept(row: FriendshipRow) {
    setError(null);
    setVisibleRows((current) => current.map((item) => item.id === row.id ? { ...item, status: "accepted" } : item));
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", row.id);
      const result = await acceptFriend(formData).catch(lostConnection("The request was not accepted."));
      if (!result.ok && mountedRef.current) {
        setVisibleRows((current) => current.map((item) => item.id === row.id ? row : item));
        setError(result.error);
      }
    });
  }

  function commitRemoval(row: FriendshipRow) {
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", row.id);
      const result = await removeFriend(formData).catch(lostConnection("The friendship was not removed."));
      if (!result.ok && mountedRef.current) {
        setVisibleRows((current) => current.some((item) => item.id === row.id) ? current : [...current, row]);
        setError(result.error);
      }
      if (mountedRef.current) setNotice((current) => current?.row.id === row.id ? null : current);
    });
  }

  function scheduleRemoval(row: FriendshipRow, label: string) {
    if (removalTimerRef.current) {
      window.clearTimeout(removalTimerRef.current);
      if (notice) commitRemoval(notice.row);
    }

    const index = visibleRows.findIndex((item) => item.id === row.id);
    setVisibleRows((current) => current.filter((item) => item.id !== row.id));
    setError(null);
    setNotice({ row, label, index: Math.max(index, 0) });
    removalTimerRef.current = window.setTimeout(() => {
      removalTimerRef.current = null;
      commitRemoval(row);
    }, 6000);
  }

  function undoRemoval() {
    if (!notice) return;
    if (removalTimerRef.current) window.clearTimeout(removalTimerRef.current);
    removalTimerRef.current = null;
    const { row, index } = notice;
    setVisibleRows((current) => {
      if (current.some((item) => item.id === row.id)) return current;
      const next = [...current];
      next.splice(Math.min(index, next.length), 0, row);
      return next;
    });
    setNotice(null);
  }

  return (
    <div className="space-y-8">
      {error ? <p role="alert" data-tone="bad" className="notice">{error}</p> : null}

      {incoming.length > 0 ? (
        <section>
          <h2 className="mb-3 section-title">Requests</h2>
          <ul className="list-group [--row-inset:4.5rem]">
            {incoming.map((row) => (
              <li key={row.id} className="list-row flex-wrap">
                <Avatar url={row.requester?.avatar_url} name={row.requester?.display_name} size={44} />
                <span className="min-w-20 flex-1 font-semibold wrap-anywhere">{row.requester?.display_name ?? row.requester?.email}</span>
                <span className="ml-auto flex flex-wrap justify-end gap-1">
                  <button type="button" onClick={() => scheduleRemoval(row, "Request declined")} disabled={pending} className="btn btn-ghost px-2.5 text-muted">Decline</button>
                  <button type="button" onClick={() => accept(row)} disabled={pending} className="btn btn-primary">Accept</button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {accepted.length > 0 ? (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="section-title">Your Friends <span className="text-base font-normal tracking-normal text-muted">{accepted.length}</span></h2>
            <button type="button" aria-pressed={editing} onClick={() => setEditing((on) => !on)} className="see-all">{editing ? "Done" : "Edit"}</button>
          </div>
          <ul className="list-group [--row-inset:4.5rem]">
            {accepted.map((row) => {
              const person = other(row);
              const name = person?.display_name ?? person?.email ?? "Friend";
              const personId = row.user_id === meId ? row.friend_id : row.user_id;
              const insight = insights[personId];
              const facts = [
                insight?.sharedAlbums ? `${insight.sharedAlbums} shared` : null,
                insight?.scoredAlbums ? `${albumScore(insight.average)} average` : null,
              ].filter(Boolean).join(", ");
              return (
                <li key={row.id} className="flex items-center pr-4 transition-colors has-[a:hover]:bg-ivory">
                  <Link href={`/friends/${personId}`} className="flex min-h-[3.75rem] min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-ink">
                    <Avatar url={person?.avatar_url} name={person?.display_name} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{name}</span>
                      <span className="block truncate text-sm text-muted">{facts || "No visible scores yet"}</span>
                    </span>
                    {!editing && insight?.matchPct != null ? (
                      <span className="shrink-0 text-right text-lg leading-6 font-bold tabular-nums">
                        {insight.matchPct}%<span className="block text-xs font-normal text-muted">match</span>
                      </span>
                    ) : null}
                  </Link>
                  {editing ? (
                    <button type="button" aria-label={`Unfriend ${name}`} onClick={() => scheduleRemoval(row, `${name} removed`)} disabled={pending} className="btn btn-danger -mr-2 shrink-0 px-3">Unfriend</button>
                  ) : insight?.favourite ? (
                    <Link href={`/album/${insight.favourite.id}`} title={`One of their highest scores: ${insight.favourite.title}`} aria-label={`${insight.favourite.title}, one of ${name}’s highest scores`} className="ml-3 shrink-0 rounded-thumb max-[359px]:hidden">
                      <CoverImage url={insight.favourite.cover_image_url} alt="" className="size-11" />
                    </Link>
                  ) : null}
                </li>
              );
            })}
          </ul>
          {accepted.some((row) => insights[row.user_id === meId ? row.friend_id : row.user_id]?.matchPct != null) ? (
            <p className="mt-2 px-4 text-xs text-muted">Match is how close your album scores are, once you share three albums. Covers are one of each friend&apos;s highest scores.</p>
          ) : null}
        </section>
      ) : null}

      {outgoing.length > 0 ? (
        <section>
          <h2 className="mb-3 section-title">Sent Requests</h2>
          <ul className="list-group [--row-inset:4.5rem]">
            {outgoing.map((row) => (
              <li key={row.id} className="list-row">
                <Avatar url={row.recipient?.avatar_url} name={row.recipient?.display_name} size={44} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{row.recipient?.display_name ?? row.recipient?.email}</span>
                  <span className="block text-sm text-muted">Waiting for an answer</span>
                </span>
                <button type="button" onClick={() => scheduleRemoval(row, "Request cancelled")} disabled={pending} className="btn btn-ghost -mr-2 shrink-0 px-3">Cancel</button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {notice ? (
        <div className="rating-save-toast fixed right-4 left-4 z-50 flex items-center gap-3 bg-ink py-2 pr-2 pl-4 text-paper shadow-(--shadow-lifted) sm:right-6 sm:left-auto sm:w-96">
          <span role="status" aria-live="polite" className="min-w-0 flex-1 truncate text-sm font-medium">{notice.label}</span>
          <button type="button" onClick={undoRemoval} className="btn shrink-0 bg-paper/15 text-paper hover:bg-paper/25">Undo</button>
        </div>
      ) : null}
    </div>
  );
}
