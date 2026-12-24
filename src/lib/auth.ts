import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

/**
 * The signed-in user's id, or null. Checked once per request, however many parts
 * of a page ask. `getClaims` verifies the signed token (locally when the project
 * uses signing keys, otherwise with the auth server), and RLS still decides what
 * they can read. Use `getUser` for account changes such as passwords.
 */
export const getSessionUser = cache(async function getSessionUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data ? { id: data.claims.sub } : null;
});

/** The signed-in user, redirecting to /login if absent. */
export async function requireUser() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** The signed-in user's profile row, or null. */
export const getMyProfile = cache(async function getMyProfile(): Promise<Profile | null> {
  const user = await getSessionUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, visibility, hide_activity, share_listening, created_at")
    .eq("id", user.id)
    .single();
  return (data as Profile) ?? null;
});
