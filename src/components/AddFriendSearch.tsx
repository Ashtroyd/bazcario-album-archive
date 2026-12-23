"use client";

import { useState, useTransition } from "react";
import {
  searchUsers,
  sendFriendRequest,
  type FoundUser,
} from "@/app/actions/friends";
import { Avatar } from "@/components/Avatar";
import { SearchField } from "@/components/ui/SearchField";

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
    <div className="space-y-3">
      <div className="px-1">
        <h3 className="card-title">Find Someone Here</h3>
        <p className="mt-0.5 text-sm text-muted">They get a request to accept.</p>
      </div>
      <form role="search" onSubmit={doSearch}>
        <SearchField aria-label="Search friends by name or email" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or email" />
        <button type="submit" disabled={pending || q.trim().length < 2} className="hidden">Search</button>
      </form>

      <p role="status" className="px-4 text-sm text-muted empty:hidden">
        {pending ? "Searching…" : searched && results.length === 0 ? "Nobody found. Try their full email, or send your invite link." : null}
      </p>

      {results.length > 0 && (
        <ul className="list-group [--row-inset:4.25rem]">
          {results.map((u) => {
            const sent = sentIds.has(u.id);
            return (
              <li key={u.id} className="list-row">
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
