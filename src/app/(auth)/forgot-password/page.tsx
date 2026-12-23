"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    setLoading(false);
    if (error) {
      setError(error.message);
      return;
    }
    setSent(true);
  }

  return (
    <div className="w-full max-w-sm">
      <h2 className="mb-4 text-center section-title">
        Reset Your Password
      </h2>

      {sent ? (
        <p role="status" data-tone="good" className="notice">
          If an account exists for <strong>{email}</strong>, a reset link is on
          its way. Check your inbox (and spam).
        </p>
      ) : (
        <form onSubmit={onSubmit}>
          <div className="list-group">
            <label className="form-row" data-text>
              <span className="form-label">Email</span>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                aria-describedby={error ? "form-error" : undefined}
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
            {loading ? "Sending…" : "Send Reset Link"}
          </button>
        </form>
      )}

      <p className="mt-4 text-center text-sm text-muted">
        <Link href="/login" className="-my-3 inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
