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
    <div className="card w-full max-w-sm">
      <h2 className="mb-4 section-title">
        Create Your Account
      </h2>

      {sp.error && (
        <p role="alert" data-tone="bad" className="mb-3 notice">
          {sp.error}
        </p>
      )}

      <form action={signup} className="space-y-4">
        <input type="hidden" name="redirect" value={next} />
        <div>
          <label className="label" htmlFor="display_name">
            Display name
          </label>
          <input
            id="display_name"
            name="display_name"
            type="text"
            required
            className="input"
            placeholder="Bazcario"
          />
        </div>
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            className="input"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            className="input"
            placeholder="At least 6 characters"
          />
        </div>
        <button type="submit" className="btn btn-lg btn-primary mt-2 w-full">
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
