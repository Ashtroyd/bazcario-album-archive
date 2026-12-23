"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  createExtensionToken,
  revokeExtensionToken,
  setShareListening,
} from "@/app/actions/profile";
import type { ExtensionAccessToken } from "@/lib/types";
import { lostConnection } from "@/lib/lostConnection";

function shortDate(value: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function SpotifyExtensionCard({
  connections,
  shareListening,
  activityHidden,
}: {
  connections: ExtensionAccessToken[];
  shareListening: boolean;
  activityHidden: boolean;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const [sharing, setSharing] = useOptimistic(shareListening);

  function generate() {
    setError(null);
    startTransition(async () => {
      const result = await createExtensionToken().catch(lostConnection("The token wasn’t created."));
      if (!result.ok) setError(result.error);
      else setToken(result.token);
    });
  }

  function revoke(id: string) {
    setError(null);
    startTransition(async () => {
      const failed = await revokeExtensionToken(id).catch(lostConnection("This wasn’t disconnected."));
      if (failed) setError(failed.error);
    });
  }

  function share(next: boolean) {
    setError(null);
    startTransition(async () => {
      setSharing(next);
      const result = await setShareListening(next).catch(lostConnection("Your change was not saved."));
      if (!result.ok) setError(result.error);
    });
  }

  async function copyToken() {
    if (!token) return;
    await navigator.clipboard.writeText(token);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  }

  return (
    <section id="spotify-extension" aria-labelledby="spotify-extension-title" className="scroll-mt-6">
      <h3 id="spotify-extension-title" className="mb-2 px-4 card-title">Spotify Extension</h3>
      <div className="list-group">
        {connections.map((connection) => (
          <div key={connection.id} className="list-row justify-between">
            <span className="min-w-0">
              <span className="block truncate">{connection.label}</span>
              <span className="block text-xs text-muted">
                {connection.last_used_at ? `Used ${shortDate(connection.last_used_at)}` : "Not used yet"}
                {`, expires ${shortDate(connection.expires_at)}`}
              </span>
            </span>
            <button type="button" aria-label={`Disconnect ${connection.label}`} onClick={() => revoke(connection.id)} disabled={pending} className="btn btn-danger -mr-2 shrink-0 px-3">
              Disconnect
            </button>
          </div>
        ))}
        {token ? (
          <>
            <code tabIndex={0} aria-label="Connection token" className="block overflow-x-auto px-4 py-3.5 text-xs whitespace-nowrap text-body">{token}</code>
            <button type="button" onClick={copyToken} aria-describedby="token-help" className="form-action">{copied ? "Copied" : "Copy Token"}</button>
          </>
        ) : (
          <button type="button" onClick={generate} disabled={pending} className="form-action">{pending ? "Creating…" : "Create Connection Token"}</button>
        )}
      </div>
      {error && <p role="alert" className="form-foot text-danger">{error}</p>}
      <p id="token-help" className="form-foot">
        {token ? (
          <><span className="font-semibold text-ink">Copy this token now.</span> It is only shown once. Paste it into the extension’s connection screen.</>
        ) : (
          "Rate the current track from the Album Archive panel inside Spotify on your computer."
        )}
      </p>

      {(connections.length > 0 || shareListening) && (
        <div className="mt-5">
          <div className="list-group">
            <label className="form-row cursor-pointer justify-between">
              Share What I&apos;m Playing
              <input type="checkbox" role="switch" checked={sharing} disabled={pending} onChange={(event) => share(event.target.checked)} aria-describedby="share-help" className="switch" />
            </label>
          </div>
          <p id="share-help" className="form-foot">
            {sharing && activityHidden
              ? "Paused while Hide My Activity is on."
              : "Accepted friends see your current or last track. Only the latest one is kept. Needs the newest version of the extension: rerun the installer to update."}
          </p>
        </div>
      )}
    </section>
  );
}
