import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSessionGone } from "@/lib/session-gone";

const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/auth",
  "/forgot-password",
  "/reset-password",
  // Friend invites greet people who have no account yet.
  "/invite",
  "/manifest.webmanifest",
  // Spicetify authenticates with a restricted bearer token in each handler,
  // not the browser's Supabase cookie.
  "/api/extension",
  // Scheduled jobs check their own CRON_SECRET bearer token.
  "/api/cron",
];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

/**
 * Refreshes the Supabase auth session on every request and redirects
 * unauthenticated users away from protected routes.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // IMPORTANT: do not run code between createServerClient and getClaims(). It
  // refreshes an expired session and verifies the token before anything renders.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims;

  const pathname = request.nextUrl.pathname;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // The whole address, so "/artist?name=…" comes back to that artist.
    url.search = "";
    url.searchParams.set("redirect", pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  // Signed-in users shouldn't see auth pages. A token stays valid for a while
  // after its account is deleted, and the app sends those people here, so ask the
  // auth server before sending them back. Only its clear "no" signs anyone out.
  if (user && (pathname === "/login" || pathname === "/signup")) {
    const { error } = await supabase.auth.getUser();
    if (isSessionGone(error)) {
      await supabase.auth.signOut({ scope: "local" });
      return supabaseResponse;
    }
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
