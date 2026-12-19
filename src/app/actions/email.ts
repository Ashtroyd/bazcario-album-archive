"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mailConfigured } from "@/lib/email/mail";
import { sendYearRecap } from "@/lib/email/run";

export type EmailActionResult = { ok: boolean; message: string };

/** Turn the year-in-music email on or off for the signed-in user. */
export async function setYearRecapEmail(on: boolean): Promise<EmailActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in again to change this." };
  const { error } = await supabase.from("email_prefs")
    .upsert({ user_id: user.id, year_recap: on === true, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  return error ? { ok: false, message: "Couldn't save that. Try again." } : { ok: true, message: "" };
}

/** Email the signed-in user a preview of this year's recap. Once an hour at most. */
export async function sendTestEmail(): Promise<EmailActionResult> {
  if (!mailConfigured()) return { ok: false, message: "Email isn't set up on this server yet." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, message: "Sign in again to send a preview." };
  if (!user.email || !user.email_confirmed_at) return { ok: false, message: "Your account has no confirmed email address." };

  const db = createAdminClient();
  const period = new Date().toISOString().slice(0, 13);
  const { error: claim } = await db.from("email_sends").insert({ user_id: user.id, kind: "test", period });
  if (claim) return { ok: false, message: "A preview was sent in the last hour. Check your inbox and spam folder." };
  try {
    const { data: profile } = await db.from("profiles").select("display_name").eq("id", user.id).maybeSingle();
    await sendYearRecap(db, { id: user.id, email: user.email, name: profile?.display_name ?? null }, new Date().getUTCFullYear(), true);
    return { ok: true, message: `Sent a preview to ${user.email}.` };
  } catch (err) {
    await db.from("email_sends").delete().eq("user_id", user.id).eq("kind", "test").eq("period", period);
    console.error(JSON.stringify({ event: "test_email_failed", reason: err instanceof Error ? err.message : "unknown" }));
    return { ok: false, message: "The email service didn't accept it. Try again later." };
  }
}
