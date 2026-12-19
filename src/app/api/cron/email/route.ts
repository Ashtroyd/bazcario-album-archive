import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { missingMailEnv } from "@/lib/email/mail";
import { runEmailJobs } from "@/lib/email/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily email job, called by Supabase pg_cron (job "send-email", see
 * supabase/migrations/20261219130100_schedule_email.sql). A no-op until mail is configured.
 */
async function handle(request: Request) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const missing = missingMailEnv();
  if (missing.length) {
    console.log(JSON.stringify({ event: "email_not_configured", missing }));
    return NextResponse.json({ skipped: "not_configured", missing });
  }
  try {
    const summary = await runEmailJobs({ deadline: Date.now() + 240_000 });
    console.log(JSON.stringify({ event: "email_run", ...summary }));
    return NextResponse.json(summary);
  } catch (error) {
    console.error(JSON.stringify({ event: "email_run_failed", reason: error instanceof Error ? error.message : "unknown" }));
    return NextResponse.json({ error: "run_failed" }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
