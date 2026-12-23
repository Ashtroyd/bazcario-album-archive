import type { Metadata } from "next";
import Link from "next/link";
import { signup } from "@/app/actions/auth";
import { safePath, withNext } from "@/lib/safe-path";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; redirect?: string }>;
}) {
  const sp = await searchParams;
  const next = safePath(sp.redirect);

  return (
    <div className="w-full max-w-sm">
      <h2 className="mb-4 text-center section-title">
        Create Your Account
      </h2>

      <form action={signup}>
        <input type="hidden" name="redirect" value={next} />
        <div className="list-group">
          <label className="form-row" data-text>
            <span className="form-label">Name</span>
            <input
              id="display_name"
              name="display_name"
              type="text"
              required
              placeholder="Bazcario"
              aria-describedby={sp.error ? "form-error" : undefined}
              aria-label="Display name"
              className="form-value"
            />
          </label>
          <label className="form-row" data-text>
            <span className="form-label">Email</span>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              aria-describedby={sp.error ? "form-error" : undefined}
              className="form-value"
            />
          </label>
          <label className="form-row" data-text>
            <span className="form-label">Password</span>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              placeholder="At least 6 characters"
              aria-describedby={sp.error ? "form-error" : undefined}
              className="form-value"
            />
          </label>
        </div>
        {sp.error && (
          <p id="form-error" role="alert" className="form-foot text-danger">
            {sp.error}
          </p>
        )}
        <button type="submit" className="btn btn-lg btn-primary mt-5 w-full">
          Sign Up
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        Already have an account?{" "}
        <Link href={withNext("/login", next)} className="-my-3 inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
