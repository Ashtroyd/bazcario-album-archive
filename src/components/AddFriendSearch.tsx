"use client";

import { useState, useTransition } from "react";
import {
  searchUsers,
  sendFriendRequest,
  type FoundUser,
} from "@/app/actions/friends";
import { Avatar } from "@/components/Avatar";

export function AddFriendSearch() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoundUser[]>([]);
  const [searched, setSearched] = useState(false);
  const [pending, startSearch] = useTransition();
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [, startSend] = useTransition();

  function doSearch(e: React.FormEvent) {
    e.preventDefault();
    startSearch(async () => {
      const r = await searchUsers(q);
      setResults(r);
      setSearched(true);
    });
  }

  function send(id: string) {
    setSentIds((prev) => new Set(prev).add(id));
    startSend(async () => {
      const fd = new FormData();
      fd.set("friend_id", id);
      await sendFriendRequest(fd);
    });
  }

  return (
    <div className="card space-y-3">
      <div>
        <h3 className="card-title">Find Someone Here</h3>
        <p className="mt-0.5 text-sm text-muted">They get a request to accept.</p>
      </div>
      <form onSubmit={doSearch} className="flex gap-2">
        <input
          aria-label="Search friends by name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or email"
          className="input"
        />
        <button
          type="submit"
          disabled={pending || q.trim().length < 2}
          className="btn btn-outline whitespace-nowrap"
        >
          {pending ? "Searching…" : "Search"}
        </button>
      </form>

      {searched && results.length === 0 && (
        <p role="status" className="text-sm text-muted">Nobody found. Try their full email, or send your invite link.</p>
      )}

      {results.length > 0 && (
        <ul>
          {results.map((u) => {
            const sent = sentIds.has(u.id);
            return (
              <li key={u.id} className="flex min-h-[3.75rem] items-center gap-3 border-line not-first:border-t-[0.5px]">
                <Avatar url={u.avatar_url} name={u.display_name} size={40} />
                <span className="min-w-0 flex-1 font-semibold text-ink wrap-anywhere">{u.display_name ?? u.email}</span>
                <button
                  type="button"
                  disabled={sent}
                  onClick={() => send(u.id)}
                  className="btn btn-outline shrink-0"
                >
                  {sent ? "Sent" : "Add"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
