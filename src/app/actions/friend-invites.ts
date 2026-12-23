"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { invitePath, isInviteToken } from "@/lib/friend-invite";
import { withNext } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

/** Your invite link's token, made now if you have none. `replace` retires the old one. */
export async function createFriendInvite(replace = false) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, error: "Sign in again to get your link." };

  if (replace) {
    const { error } = await supabase.from("friend_invites").delete().eq("user_id", user.id);
    if (error) return { ok: false as const, error: "Your link wasn't changed. Try again." };
  }
  // A second tab may have made one already; reading it back covers both.
  await supabase.from("friend_invites").insert({ user_id: user.id });
  const { data } = await supabase.from("friend_invites").select("token").eq("user_id", user.id).maybeSingle();
  revalidatePath("/friends");
  if (!data) return { ok: false as const, error: "Your link couldn't be made. Try again." };
  return { ok: true as const, token: data.token as string };
}

export async function acceptFriendInvite(formData: FormData) {
  const token = formData.get("token");
  if (!isInviteToken(token)) redirect("/friends");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(withNext("/login", invitePath(token)));

  const { data: inviter, error } = await supabase.rpc("accept_friend_invite", { invite_token: token });
  if (error) redirect(`${invitePath(token)}?error=1`);
  // Reset or deleted since the page opened: the page explains.
  if (!inviter) redirect(invitePath(token));
  revalidatePath("/", "layout");
  redirect(inviter === user.id ? "/friends" : `/friends/${inviter}`);
}
