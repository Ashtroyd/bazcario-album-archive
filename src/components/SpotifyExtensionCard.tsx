"use client";

import { useOptimistic, useState, useTransition } from "react";
import {
  createExtensionToken,
  revokeExtensionToken,
  setShareListening,
} from "@/app/actions/profile";
import type { ExtensionAccessToken } from "@/lib/types";

function shortDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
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
      const result = await createExtensionToken();
      if (!result.ok) setError(result.error);
      else setToken(result.token);
    });
  }

  function revoke(id: string) {
    startTransition(async () => revokeExtensionToken(id));
  }

  function share(next: boolean) {
    setError(null);
    startTransition(async () => {
      setSharing(next);
      const result = await setShareListening(next);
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
      <div className="list-group">
        <div className="space-y-3 p-4">
          <div>
            <h3 id="spotify-extension-title" className="card-title">Spotify Extension</h3>
            <p className="mt-0.5 text-sm text-muted">Rate the current track from the Album Archive panel inside Spotify on your computer.</p>
          </div>
          {token ? (
            <div className="space-y-3 rounded-field bg-ivory p-4">
              <p className="text-sm text-body"><span className="font-semibold text-ink">Copy this token now.</span> It is only shown once. Paste it into the extension’s connection screen.</p>
              <code tabIndex={0} aria-label="Connection token" className="block overflow-x-auto rounded-thumb bg-surface px-3 py-2.5 text-xs whitespace-nowrap text-body">{token}</code>
              <button type="button" onClick={copyToken} className="btn btn-outline">
                {copied ? "Copied" : "Copy Token"}
              </button>
            </div>
          ) : (
            <button type="button" onClick={generate} disabled={pending} className="btn btn-outline">
              {pending ? "Creating…" : "Create Connection Token"}
            </button>
          )}
          {error && <p role="alert" data-tone="bad" className="notice">{error}</p>}
        </div>

        {(connections.length > 0 || shareListening) && (
          <label className="list-row cursor-pointer justify-between gap-4 py-3">
            <span>
              <span className="block">Share What I&apos;m Playing</span>
              <span className="block text-xs text-muted">
                {sharing && activityHidden
                  ? "Paused while Hide My Activity is on."
                  : "Accepted friends see your current or last track. Only the latest one is kept. Needs the newest version of the extension: rerun the installer to update."}
              </span>
            </span>
            <input type="checkbox" role="switch" checked={sharing} disabled={pending} onChange={(event) => share(event.target.checked)} className="switch" />
          </label>
        )}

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
      </div>
    </section>
  );
}
