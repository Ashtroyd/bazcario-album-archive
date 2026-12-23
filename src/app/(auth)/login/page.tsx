import type { Metadata } from "next";
import Link from "next/link";
import { login } from "@/app/actions/auth";
import { safePath, withNext } from "@/lib/safe-path";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    message?: string;
    redirect?: string;
    email?: string;
  }>;
}) {
  const sp = await searchParams;
  const next = safePath(sp.redirect);

  return (
    <div className="w-full max-w-sm">
      <h2 className="mb-4 text-center section-title">Sign In</h2>

      {sp.message && (
        <p role="status" data-tone="good" className="mb-3 notice">
          {sp.message}
        </p>
      )}
      <form action={login}>
        <input type="hidden" name="redirect" value={next} />
        <div className="list-group">
          <label className="form-row" data-text>
            <span className="form-label">Email</span>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={sp.email ?? ""}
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
              autoComplete="current-password"
              required
              placeholder="Required"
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
        <div className="mt-2 text-right">
          <Link
            href="/forgot-password"
            className="inline-flex min-h-11 items-center px-4 text-sm text-accent-ink hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <button type="submit" className="btn btn-lg btn-primary mt-2 w-full">
          Sign In
        </button>
      </form>

      <p className="mt-4 text-center text-sm text-muted">
        No account?{" "}
        <Link href={withNext("/signup", next)} className="-my-3 inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">
          Sign up
        </Link>
      </p>
    </div>
  );
}
