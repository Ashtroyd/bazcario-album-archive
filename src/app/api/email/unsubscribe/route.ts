import { readUnsubscribeToken } from "@/lib/email/tokens";
import { emailSigningSecret } from "@/lib/email/mail";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * One-click unsubscribe (RFC 8058). Mail clients POST here straight from the
 * List-Unsubscribe header; a person clicking the link in the email gets GET,
 * which only shows a confirm page, so link scanners can't unsubscribe anyone.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const token = url.searchParams.get("t") ?? (form?.get("t") as string | null) ?? "";
  const parsed = readUnsubscribeToken(token, emailSigningSecret());
  if (!parsed || !process.env.SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: "invalid_link" }, { status: 400 });
  const { error } = await createAdminClient().from("email_prefs").upsert(
    { user_id: parsed.userId, [parsed.kind]: false, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );
  if (error) return Response.json({ error: "save_failed" }, { status: 502 });
  if (form?.get("from") === "page") return Response.redirect(new URL(`/unsubscribe?done=${parsed.kind}`, url), 303);
  return Response.json({ unsubscribed: parsed.kind });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  return Response.redirect(new URL(`/unsubscribe?t=${encodeURIComponent(url.searchParams.get("t") ?? "")}`, url), 303);
}
