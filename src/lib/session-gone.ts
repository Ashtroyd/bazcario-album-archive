import { isAuthSessionMissingError, type AuthError } from "@supabase/supabase-js";

/**
 * Whether the auth server's answer means this account or session no longer
 * exists. Timeouts, rate limits and server errors don't count, so a passing
 * fault never signs anyone out.
 */
export function isSessionGone(error: AuthError | null): boolean {
  return error?.code === "user_not_found" || isAuthSessionMissingError(error);
}
