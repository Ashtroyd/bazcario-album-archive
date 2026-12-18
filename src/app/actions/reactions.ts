"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isReaction, type ReactionTarget } from "@/lib/reactions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReactionResult = { ok: true; reacted: boolean } | { ok: false; error: string };

/** Add your reaction to a friend's rating or listen, or remove it if it's already there. */
export async function toggleReaction(input: {
  targetType: ReactionTarget;
  targetId: string;
  emoji: string;
}): Promise<ReactionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to react." };
  if (!isReaction(input.emoji)) return { ok: false, error: "That reaction isn't available." };
  if (!UUID.test(input.targetId) || !["rating", "listen"].includes(input.targetType)) {
    return { ok: false, error: "This post couldn't be found." };
  }

  const { data: existing } = await supabase
    .from("reactions")
    .select("id")
    .eq("user_id", user.id)
    .eq("target_type", input.targetType)
    .eq("target_id", input.targetId)
    .eq("emoji", input.emoji)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase.from("reactions").delete().eq("id", existing.id);
    if (error) return { ok: false, error: "Couldn't remove your reaction. Try again." };
    refresh();
    return { ok: true, reacted: false };
  }

  // RLS only returns the target if you can see it.
  const { data: target } = await supabase
    .from(input.targetType === "rating" ? "ratings" : "listens")
    .select("user_id")
    .eq("id", input.targetId)
    .maybeSingle();
  if (!target) return { ok: false, error: "This post couldn't be found." };
  if (target.user_id === user.id) return { ok: false, error: "You can't react to your own post." };

  const { error } = await supabase.from("reactions").insert({
    user_id: user.id,
    target_type: input.targetType,
    target_id: input.targetId,
    target_owner: target.user_id,
    emoji: input.emoji,
  });
  if (error && error.code !== "23505") return { ok: false, error: "Couldn't add your reaction. Try again." };
  refresh();
  return { ok: true, reacted: true };
}

function refresh() {
  revalidatePath("/activity");
}
