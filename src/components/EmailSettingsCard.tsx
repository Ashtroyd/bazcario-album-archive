"use client";

import { useState } from "react";
import { sendTestEmail, setYearRecapEmail } from "@/app/actions/email";

/** Profile → Email: the year-in-music email switch and a preview button. */
export function EmailSettingsCard({ yearRecap }: { yearRecap: boolean }) {
  const [on, setOn] = useState(yearRecap);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function toggle(next: boolean) {
    setBusy(true); setOn(next); setMessage("");
    try {
      const result = await setYearRecapEmail(next);
      if (!result.ok) { setOn(!next); setMessage(result.message); }
    } catch { setOn(!next); setMessage("Couldn't save that. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  async function preview() {
    setBusy(true); setMessage("Sending…");
    try { setMessage((await sendTestEmail()).message); }
    catch { setMessage("Couldn't reach the archive. Try again."); }
    finally { setBusy(false); }
  }

  return <section className="card space-y-3" aria-labelledby="email-settings">
    <h2 id="email-settings" className="font-semibold text-ink">Email</h2>
    <label className="flex min-h-11 cursor-pointer items-start gap-3">
      <input type="checkbox" checked={on} disabled={busy} onChange={(e) => toggle(e.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-[var(--accent)]" />
      <span>
        <span className="block text-sm font-medium text-ink">Year in music email</span>
        <span className="block text-xs text-muted">One email in the first week of January with your year in the archive. Sent only if you rated at least 3 albums.</span>
      </span>
    </label>
    <button type="button" onClick={preview} disabled={busy} className="btn btn-outline text-sm">Email me a preview</button>
    {message && <p role="status" className="text-sm text-body">{message}</p>}
  </section>;
}
