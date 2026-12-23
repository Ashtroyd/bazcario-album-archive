"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requestOrigin } from "@/lib/request-origin";
import { safePath, withNext } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

export async function login(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const next = safePath(formData.get("redirect"));

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    redirect(withNext(`/login?error=${encodeURIComponent(error.message)}`, next));
  }
  revalidatePath("/", "layout");
  redirect(next);
}

export async function signup(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const displayName =
    String(formData.get("display_name") || "").trim() || email.split("@")[0];
  const next = safePath(formData.get("redirect"));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      // Someone who came from an invite goes back to it from the email.
      ...(next !== "/" && {
        emailRedirectTo: `${await requestOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
      }),
    },
  });
  if (error) {
    redirect(withNext(`/signup?error=${encodeURIComponent(error.message)}`, next));
  }
  if (data.session) {
    // Email confirmation disabled — user is signed in immediately.
    revalidatePath("/", "layout");
    redirect(next);
  }
  const params = new URLSearchParams({
    message: "Account created. Check your email to confirm, then sign in.",
    email,
  });
  redirect(withNext(`/login?${params.toString()}`, next));
}

export async function signout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
