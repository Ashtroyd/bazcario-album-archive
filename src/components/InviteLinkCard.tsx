"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { createFriendInvite } from "@/app/actions/friend-invites";
import { IconShare } from "@/components/icons";
import { invitePath } from "@/lib/friend-invite";

const never = () => () => {};

export function InviteLinkCard({ initialToken, origin }: { initialToken: string | null; origin: string }) {
  const [token, setToken] = useState(initialToken);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const canShare = useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
  const url = token ? origin + invitePath(token) : "";

  function create(replace: boolean) {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await createFriendInvite(replace);
      if (!result.ok) return setError(result.error);
      setToken(result.token);
      setConfirming(false);
      if (replace) setMessage("New link ready. The old one no longer works.");
    });
  }

  async function copy() {
    setError(null);
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied.");
    } catch {
      setError("Copying was blocked. Select the link and copy it yourself.");
    }
  }

  async function share() {
    try {
      await navigator.share({ title: "Album Archive", text: "Be my friend on Album Archive", url });
    } catch (reason) {
      // Closing the share sheet also lands here.
      if (!(reason instanceof DOMException && reason.name === "AbortError")) await copy();
    }
  }

  return (
    <div>
      <div className="mb-3 px-1">
        <h3 className="card-title">Your Invite Link</h3>
        <p className="mt-0.5 text-sm text-muted">Send it to anyone, even without an account. They become your friend when they accept.</p>
      </div>

      <div className="list-group">
        {token ? (
          <>
            <div className="form-row" data-text>
              <input aria-label="Your invite link" readOnly value={url} onFocus={(event) => event.target.select()} className="form-value truncate text-muted" />
            </div>
            <button type="button" onClick={copy} className="form-action">Copy Link</button>
            {canShare && <button type="button" onClick={share} className="form-action justify-between">Share<IconShare size={18} /></button>}
            {confirming ? (
              <>
                <button type="button" onClick={() => create(true)} disabled={pending} aria-describedby="replace-link" className="form-action text-danger">Replace It</button>
                <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="form-action">Keep It</button>
              </>
            ) : (
              <button type="button" onClick={() => { setMessage(null); setConfirming(true); }} className="form-action">Replace Link</button>
            )}
          </>
        ) : (
          <button type="button" onClick={() => create(false)} disabled={pending} className="form-action">{pending ? "Creating link…" : "Create Invite Link"}</button>
        )}
      </div>

      {token && confirming ? (
        <p id="replace-link" className="form-foot">Anyone you sent the old link to won&apos;t be able to use it. People who already joined stay friends.</p>
      ) : null}
      <p role="status" aria-live="polite" className="form-foot empty:hidden">{message}</p>
      {error && <p role="alert" className="form-foot text-danger">{error}</p>}
    </div>
  );
}
