import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadYearRecap } from "@/lib/year-recap-data";
import { dailyCounts, scoredAlbums, streaks, topGenre } from "@/lib/yearRecap";
import { unsubscribeToken, type EmailKind } from "./tokens";
import { emailSigningSecret, sendMail, siteUrl } from "./mail";
import { yearRecapEmail, type RecapEmailData } from "./year-recap-email";

/** Resend's free tier allows 100 emails a day; leave room for sign-in mail. */
export const DAILY_SEND_CAP = 80;
/** A year needs this many rated albums before it gets an email. */
export const MIN_ALBUMS = 3;

/** Year recaps go out in the first week of January (UTC), for the year before. */
export function recapYearFor(now: Date): number | null {
  return now.getUTCMonth() === 0 && now.getUTCDate() <= 7 ? now.getUTCFullYear() - 1 : null;
}

export type Recipient = { id: string; email: string; name: string | null };

async function recipients(db: SupabaseClient): Promise<Recipient[]> {
  const users: Recipient[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) if (u.email && u.email_confirmed_at) users.push({ id: u.id, email: u.email, name: null });
    if (data.users.length < 1000) break;
  }
  const { data: profiles } = await db.from("profiles").select("id,display_name");
  const names = new Map((profiles ?? []).map((p) => [p.id as string, (p.display_name as string | null) ?? null]));
  return users.map((u) => ({ ...u, name: names.get(u.id) ?? null }));
}

export const unsubscribeUrl = (userId: string, kind: EmailKind) =>
  `${siteUrl()}/api/email/unsubscribe?t=${unsubscribeToken(userId, kind, emailSigningSecret())}`;

async function recapData(db: SupabaseClient, userId: string, year: number): Promise<RecapEmailData> {
  const scope = { kind: "year" as const, year };
  const data = await loadYearRecap(db, userId, scope, new Date(Date.UTC(year, 11, 31, 12)));
  const albums = scoredAlbums(data.ratings, scope);
  const { activeDays, longest } = streaks(dailyCounts(data.activityDates));
  return {
    year,
    albums: albums.length,
    tracksRated: data.tracksRated,
    listens: data.listenCount,
    activeDays,
    longestStreak: longest,
    average: albums.length ? albums.reduce((n, a) => n + a.score, 0) / albums.length : null,
    top: albums.slice(0, 3).map((a) => ({ title: a.album.title, artist: a.album.artist, score: a.score })),
    genre: topGenre(albums)?.genre ?? null,
  };
}

/** Build and send one recap. `preview` marks the subject and skips the quiet-year check. */
export async function sendYearRecap(db: SupabaseClient, to: Recipient, year: number, preview = false): Promise<"sent" | "quiet"> {
  const data = await recapData(db, to.id, year);
  if (!preview && data.albums < MIN_ALBUMS) return "quiet";
  const unsub = unsubscribeUrl(to.id, "year_recap");
  const mail = yearRecapEmail({ data, name: to.name, yearUrl: `${siteUrl()}/recap/year?year=${year}`, unsubscribeUrl: unsub, preview });
  await sendMail({ to: to.email, ...mail, unsubscribeUrl: unsub, idempotencyKey: preview ? undefined : `year_recap/${to.id}/${year}` });
  return "sent";
}

export type EmailRunSummary = { recapYear: number | null; sent: number; quiet: number; already: number; optedOut: number; failed: number; capped: boolean };

/** The daily email job. Each send is claimed in email_sends first, so reruns never double-send. */
export async function runEmailJobs({ now = new Date(), deadline }: { now?: Date; deadline: number }): Promise<EmailRunSummary> {
  const summary: EmailRunSummary = { recapYear: recapYearFor(now), sent: 0, quiet: 0, already: 0, optedOut: 0, failed: 0, capped: false };
  const year = summary.recapYear;
  if (year === null) return summary;

  const db = createAdminClient();
  const [users, prefs, sends] = await Promise.all([
    recipients(db),
    db.from("email_prefs").select("user_id,year_recap"),
    db.from("email_sends").select("user_id").eq("kind", "year_recap").eq("period", String(year)),
  ]);
  const off = new Set((prefs.data ?? []).filter((p) => p.year_recap === false).map((p) => p.user_id as string));
  const done = new Set((sends.data ?? []).map((s) => s.user_id as string));
  const period = String(year);

  for (const user of users) {
    if (Date.now() > deadline) break;
    if (summary.sent >= DAILY_SEND_CAP) { summary.capped = true; break; }
    if (off.has(user.id)) { summary.optedOut++; continue; }
    if (done.has(user.id)) { summary.already++; continue; }
    // Claim first; a duplicate key means another run got there.
    const { error: claim } = await db.from("email_sends").insert({ user_id: user.id, kind: "year_recap", period });
    if (claim) { summary.already++; continue; }
    try {
      if ((await sendYearRecap(db, user, year)) === "quiet") {
        // Keep the claim so quiet years aren't re-checked every day.
        await db.from("email_sends").update({ provider_id: "skipped:quiet" }).eq("user_id", user.id).eq("kind", "year_recap").eq("period", period);
        summary.quiet++;
      } else summary.sent++;
    } catch (err) {
      await db.from("email_sends").delete().eq("user_id", user.id).eq("kind", "year_recap").eq("period", period);
      summary.failed++;
      console.error(JSON.stringify({ event: "year_recap_send_failed", reason: err instanceof Error ? err.message : "unknown" }));
    }
    // Resend allows 2 requests a second.
    await new Promise((r) => setTimeout(r, 600));
  }
  return summary;
}
