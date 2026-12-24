"use server";

import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/album-sends";
import {
  rateTogetherReason,
  toInviteFriends,
  type InviteFriend,
  type InviteFriendshipRow,
  type RateTogetherReason,
  type ScoredTrackRow,
} from "@/lib/rate-together";
import { loadPairings } from "@/lib/rate-together-data";
import { createClient } from "@/lib/supabase/server";

type Result<T = unknown> = ({ ok: true } & T) | { ok: false; reason: RateTogetherReason };

const failed = (reason: RateTogetherReason) => ({ ok: false as const, reason });

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Friends for the invite sheet, A to Z, with what can be done about each. */
export async function loadInviteFriends(
  albumId: string,
): Promise<Result<{ friends: InviteFriend[]; youArePrivate: boolean; hasTracks: boolean }>> {
  if (!isUuid(albumId)) return failed("other");
  const { supabase, user } = await signedIn();
  if (!user) return failed("signed_out");

  const [friendships, me, tracks, pairings] = await Promise.all([
    supabase
      .from("friendships")
      .select("user_id, requester:profiles!friendships_user_id_fkey(id, display_name, avatar_url, visibility), recipient:profiles!friendships_friend_id_fkey(id, display_name, avatar_url, visibility)")
      .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
      .eq("status", "accepted"),
    supabase.from("profiles").select("visibility").eq("id", user.id).maybeSingle(),
    // Who has scored each track, not what they gave it.
    supabase.from("tracks").select("scores:track_ratings(user_id)").eq("album_id", albumId),
    loadPairings(supabase, albumId),
  ]);
  const error = friendships.error ?? me.error ?? tracks.error;
  if (error) {
    console.error("Loading friends to rate with failed", error);
    return failed("other");
  }
  const rows = (tracks.data ?? []) as unknown as ScoredTrackRow[];
  return {
    ok: true,
    friends: toInviteFriends((friendships.data ?? []) as unknown as InviteFriendshipRow[], user.id, pairings, rows),
    youArePrivate: me.data?.visibility === "private",
    hasTracks: rows.length > 0,
  };
}

/** Invites one friend. Inviting again while they haven't answered changes nothing. */
export async function inviteToRateTogether(albumId: string, friendId: string): Promise<Result<{ pairingId: string }>> {
  if (!isUuid(albumId) || !isUuid(friendId)) return failed("other");
  const { supabase, user } = await signedIn();
  if (!user) return failed("signed_out");

  const { data, error } = await supabase.rpc("invite_to_rate_together", { target_album: albumId, friend: friendId });
  if (error) {
    console.error("Inviting to rate together failed", error);
    return failed(rateTogetherReason(error));
  }
  revalidatePath(`/album/${albumId}`);
  revalidatePath("/activity");
  return { ok: true, pairingId: data as string };
}

/** Runs one of the functions that take a pairing. `false` from it means there was nothing to change. */
async function change(name: "accept" | "decline" | "cancel" | "leave", pairingId: string): Promise<Result> {
  if (!isUuid(pairingId)) return failed("other");
  const { supabase, user } = await signedIn();
  if (!user) return failed("signed_out");

  const { data, error } = await supabase.rpc(`${name}_rate_together`, { pairing: pairingId });
  if (error) console.error(`Rate Together ${name} failed`, error);
  // Everywhere: scores hide or appear on most pages, and the unread badge is on all of them.
  revalidatePath("/", "layout");
  if (error) return failed(rateTogetherReason(error));
  if (data === false) return failed("changed");
  return { ok: true };
}

/** Accepts an invite. From here neither person can read the other's opinions on the album. */
export async function acceptRateTogether(pairingId: string): Promise<Result> {
  return change("accept", pairingId);
}

export async function declineRateTogether(pairingId: string): Promise<Result> {
  return change("decline", pairingId);
}

/** Takes back your own invite before it is answered. It can be sent again. */
export async function cancelRateTogether(pairingId: string): Promise<Result> {
  return change("cancel", pairingId);
}

/** Leaves for good. Confirm first: each person then sees the other's scores only once they finish. */
export async function leaveRateTogether(pairingId: string): Promise<Result> {
  return change("leave", pairingId);
}
