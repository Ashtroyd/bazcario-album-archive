"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  searchUsers,
  sendFriendRequest,
  type FoundUser,
} from "@/app/actions/friends";
import { Avatar } from "@/components/Avatar";
import { SearchField } from "@/components/ui/SearchField";
import { lostConnection } from "@/lib/lostConnection";

/** Where you stand with someone: friends, you asked them, or they asked you. */
export type FriendLink = "friends" | "sent" | "asked";

/** `links` holds everyone you have a friendship or request with, by their id. */
export function AddFriendSearch({ links }: { links: Record<string, FriendLink> }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoundUser[]>([]);
  const [searched, setSearched] = useState(false);
  const [pending, startSearch] = useTransition();
  const [shownLinks, showLink] = useOptimistic(links, (now, [id, link]: [string, FriendLink]) => ({ ...now, [id]: link }));
  const [, startSend] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function doSearch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startSearch(async () => {
      const r = await searchUsers(q).catch(lostConnection("Couldn’t search."));
      if (!Array.isArray(r)) return setError(r.error);
      setResults(r);
      setSearched(true);
    });
  }

  function send(id: string) {
    setError(null);
    startSend(async () => {
      // Adding someone who already asked you accepts their request.
      showLink([id, links[id] === "asked" ? "friends" : "sent"]);
      const fd = new FormData();
      fd.set("friend_id", id);
      const failed = await sendFriendRequest(fd).catch(lostConnection("Your request wasn’t sent."));
      if (failed) setError(failed.error);
    });
  }

  return (
    <div className="space-y-3">
      <div className="px-1">
        <h3 className="card-title">Find Someone Here</h3>
        <p className="mt-0.5 text-sm text-muted">They get a request to accept.</p>
      </div>
      <form role="search" onSubmit={doSearch}>
        <SearchField aria-label="Search friends by name or full email" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or full email" />
        <button type="submit" disabled={pending || q.trim().length < 2} className="hidden">Search</button>
      </form>

      <p role="status" className="px-4 text-sm text-muted empty:hidden">
        {pending ? "Searching…" : searched && results.length === 0 ? "Nobody found. Try their full email, or send your invite link." : null}
      </p>

      {error ? <p role="alert" className="px-4 text-sm text-danger">{error}</p> : null}

      {results.length > 0 && (
        <ul className="list-group [--row-inset:4.25rem]">
          {results.map((u) => {
            const link = shownLinks[u.id];
            return (
              <li key={u.id} className="list-row">
                <Avatar url={u.avatar_url} name={u.display_name} size={40} />
                <span className="min-w-0 flex-1 font-semibold text-ink wrap-anywhere">{u.display_name ?? "Someone"}</span>
                {link === "friends" ? (
                  <span className="shrink-0 text-sm text-muted">Friends</span>
                ) : (
                  <button
                    type="button"
                    disabled={link === "sent"}
                    onClick={() => send(u.id)}
                    className="btn btn-outline shrink-0"
                  >
                    {link === "sent" ? "Sent" : link === "asked" ? "Accept" : "Add"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
