import type { Metadata } from "next";
import Link from "next/link";
import { readUnsubscribeToken, type EmailKind } from "@/lib/email/tokens";
import { emailSigningSecret } from "@/lib/email/mail";

export const metadata: Metadata = { title: "Email preferences", robots: { index: false } };

const LABEL: Record<EmailKind, string> = { year_recap: "year-in-music emails", weekly_digest: "the weekly digest" };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ t?: string; done?: string }> }) {
  const params = await searchParams;
  const done = params.done && params.done in LABEL ? (params.done as EmailKind) : null;
  const token = params.t ?? "";
  const parsed = done ? null : readUnsubscribeToken(token, emailSigningSecret());

  return (
    <div className="card w-full max-w-sm">
      <h2 className="mb-3 font-serif text-xl font-semibold text-ink">Email preferences</h2>
      {done ? (
        <p role="status" className="text-sm text-body">
          Done. You won&apos;t get {LABEL[done]} any more. You can turn them back on under Profile → Email.
        </p>
      ) : parsed ? (
        <form method="post" action="/api/email/unsubscribe" className="space-y-4">
          <p className="text-sm text-body">Stop sending {LABEL[parsed.kind]} to this address?</p>
          <input type="hidden" name="t" value={token} />
          <input type="hidden" name="from" value="page" />
          <button type="submit" className="btn btn-primary w-full">Stop {LABEL[parsed.kind]}</button>
        </form>
      ) : (
        <p className="text-sm text-body">
          This link isn&apos;t valid any more. You can change which emails you get under Profile → Email.
        </p>
      )}
      <Link href="/" className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-accent-ink">Open the archive</Link>
    </div>
  );
}
