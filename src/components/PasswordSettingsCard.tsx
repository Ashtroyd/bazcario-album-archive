"use client";

import { useState } from "react";
import { changePassword } from "@/app/actions/profile";

const FIELDS = [
  { id: "current-password", name: "current_password", label: "Current", full: "Current password", autoComplete: "current-password", minLength: undefined },
  { id: "new-password", name: "new_password", label: "New", full: "New password", autoComplete: "new-password", minLength: 12 },
  { id: "confirm-password", name: "confirm_password", label: "Confirm", full: "Confirm new password", autoComplete: "new-password", minLength: undefined },
];

export function PasswordSettingsCard() {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function submit(formData: FormData) {
    setSaving(true); setError(null); setMessage(null);
    try {
      const result = await changePassword(formData);
      if (result.error) { setError(result.error); return; }
      setEditing(false); setMessage("Password changed.");
    } catch { setError("Couldn't change your password. Check your connection and try again."); }
    finally { setSaving(false); }
  }
  if (!editing) {
    return (
      <div>
        <div className="list-group">
          <button type="button" className="form-action" onClick={() => { setEditing(true); setError(null); setMessage(null); }}>Change Password</button>
        </div>
        {message && <p role="status" className="form-foot">{message}</p>}
      </div>
    );
  }
  return (
    <form action={submit} aria-label="Change password">
      <div className="list-group">
        {FIELDS.map(({ id, name, label, full, autoComplete, minLength }, i) => (
          <label key={id} className="form-row" data-text>
            <span className="form-label">{label}</span>
            <input
              id={id}
              name={name}
              type="password"
              aria-label={full}
              aria-describedby={error ? "password-error password-help" : "password-help"}
              autoComplete={autoComplete}
              minLength={minLength}
              placeholder="Required"
              autoFocus={i === 0}
              required
              disabled={saving}
              className="form-value"
            />
          </label>
        ))}
      </div>
      {error && <p id="password-error" role="alert" className="form-foot text-danger">{error}</p>}
      <p id="password-help" className="form-foot">Use at least 12 characters.</p>
      <div className="mt-4 flex gap-2 pt-1 [&>*]:flex-1 lg:justify-end lg:[&>*]:flex-none">
        <button type="button" disabled={saving} className="btn btn-outline" onClick={() => setEditing(false)}>Cancel</button>
        <button type="submit" disabled={saving} className="btn btn-primary">{saving ? "Saving…" : "Update Password"}</button>
      </div>
    </form>
  );
}
