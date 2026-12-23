"use server";

import { revalidatePath } from "next/cache";
import {
  cleanSendNote,
  isMissingFromDatabase,
  isUuid,
  SEND_NOTE_MAX,
  sendFailure,
  toSendFriends,
  type FriendshipRow,
  type SendFailureReason,
  type SendFriend,
} from "@/lib/album-sends";
import { createClient } from "@/lib/supabase/server";

type Result<T = unknown> = ({ ok: true } & T) | { ok: false; error: string; reason?: SendFailureReason };

async function signedIn() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return { supabase, user };
}

/** Accepted friends, A to Z, and who already has this album from you. */
export async function loadSendFriends(albumId: string): Promise<Result<{ friends: SendFriend[] }>> {
  if (!isUuid(albumId)) return { ok: false, error: "This album couldn’t be found." };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to send this album." };

  const [friendships, sends] = await Promise.all([
    supabase
      .from("friendships")
      .select("user_id, requester:profiles!friendships_user_id_fkey(id, display_name, avatar_url), recipient:profiles!friendships_friend_id_fkey(id, display_name, avatar_url)")
      .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
      .eq("status", "accepted"),
    supabase.from("album_sends").select("recipient_id").eq("sender_id", user.id).eq("album_id", albumId),
  ]);
  const error = friendships.error ?? (isMissingFromDatabase(sends.error) ? null : sends.error);
  if (error) {
    console.error("Loading friends to send to failed", error);
    return { ok: false, error: "Your friends couldn’t load. Try again." };
  }
  const sentTo = new Set((sends.data ?? []).map((row) => row.recipient_id as string));
  return { ok: true, friends: toSendFriends((friendships.data ?? []) as unknown as FriendshipRow[], user.id, sentTo) };
}

/** Sends to every friend given or to nobody. Friends who already have it are skipped, so `sent` can be 0. */
export async function sendAlbum(albumId: string, friendIds: string[], note?: string | null): Promise<Result<{ sent: number }>> {
  if (!isUuid(albumId)) return { ok: false, reason: "other", error: "This album couldn’t be found." };
  if (!Array.isArray(friendIds) || friendIds.length === 0 || friendIds.length > 1000 || !friendIds.every(isUuid)) {
    return { ok: false, reason: "other", error: "Choose at least one friend." };
  }
  const text = cleanSendNote(note);
  if (text === undefined) return { ok: false, reason: "other", error: `Keep the note to ${SEND_NOTE_MAX} characters.` };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, reason: "other", error: "Sign in again to send this album." };

  const { data, error } = await supabase.rpc("send_album", { target_album: albumId, friend_ids: friendIds, send_note: text });
  if (error) {
    console.error("Sending an album failed", error);
    return { ok: false, ...sendFailure(error) };
  }
  // Nothing to revalidate: only the sheet shows this, and it loads when opened.
  return { ok: true, sent: data as number };
}

export async function takeBackAlbum(albumId: string, friendId: string): Promise<Result> {
  if (!isUuid(albumId) || !isUuid(friendId)) return { ok: false, error: "This couldn’t be taken back." };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to take this back." };

  const { error } = await supabase.rpc("take_back_album", { target_album: albumId, friend: friendId });
  if (error) {
    console.error("Taking back an album failed", error);
    return { ok: false, error: "This wasn’t taken back. Try again." };
  }
  return { ok: true };
}

export async function dismissSentAlbum(sendId: string): Promise<Result> {
  if (!isUuid(sendId)) return { ok: false, error: "This couldn’t be dismissed." };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to dismiss this." };

  const { error } = await supabase.rpc("dismiss_album_send", { send: sendId });
  if (error) {
    console.error("Dismissing a sent album failed", error);
    return { ok: false, error: "This wasn’t dismissed. Try again." };
  }
  revalidatePath("/", "layout"); // the unread badge is on every page
  return { ok: true };
}

/** Undoes dismissSentAlbum. */
export async function restoreSentAlbum(sendId: string): Promise<Result> {
  if (!isUuid(sendId)) return { ok: false, error: "This couldn’t be brought back." };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to bring this back." };

  const { error } = await supabase.rpc("restore_album_send", { send: sendId });
  if (error) {
    console.error("Restoring a sent album failed", error);
    return { ok: false, error: "This wasn’t brought back. Try again." };
  }
  revalidatePath("/", "layout"); // the unread badge is on every page
  return { ok: true };
}

/** Puts an album in Want to Listen. One already in the queue is left as it is. */
export async function saveSentAlbum(albumId: string): Promise<Result> {
  if (!isUuid(albumId)) return { ok: false, error: "This album couldn’t be found." };
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to update your queue." };

  const { error } = await supabase
    .from("album_listening_queue")
    .upsert({ user_id: user.id, album_id: albumId, status: "want" }, { onConflict: "user_id,album_id", ignoreDuplicates: true });
  if (error) {
    console.error("Saving a sent album failed", error);
    return { ok: false, error: "Your queue wasn’t updated. Try again." };
  }
  for (const path of ["/activity", "/queue", "/", "/albums", "/friends", `/album/${albumId}`]) revalidatePath(path);
  return { ok: true };
}
