"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="w-full max-w-sm">
      <h2 className="mb-4 text-center section-title">
        Set a New Password
      </h2>
      <form onSubmit={onSubmit}>
        <div className="list-group">
          <label className="form-row" data-text>
            <span className="form-label">New</span>
            <input
              id="password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              aria-describedby={error ? "form-error" : undefined}
              aria-label="New password"
              className="form-value"
            />
          </label>
          <label className="form-row" data-text>
            <span className="form-label">Confirm</span>
            <input
              id="confirm"
              type="password"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Required"
              aria-describedby={error ? "form-error" : undefined}
              aria-label="Confirm password"
              className="form-value"
            />
          </label>
        </div>
        {error && (
          <p id="form-error" role="alert" className="form-foot text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="btn btn-lg btn-primary mt-5 w-full"
        >
          {loading ? "Saving…" : "Update Password"}
        </button>
      </form>
    </div>
  );
}
