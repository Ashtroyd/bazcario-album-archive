import { NextResponse } from "next/server";
import { safePath, withNext } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

/**
 * OAuth (Google) and email-confirmation callback. Supabase redirects here with
 * a `code` that we exchange for a session (cookies set via the server client).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safePath(searchParams.get("next"));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }
  return NextResponse.redirect(
    // A confirmation email opened in another browser confirms the account but
    // can't sign in here, so keep where they were headed.
    origin + withNext(`/login?error=${encodeURIComponent("Authentication failed")}`, next),
  );
}
