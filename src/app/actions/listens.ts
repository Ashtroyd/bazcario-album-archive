"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isValidListenDate } from "@/lib/diary";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ListenResult = { ok: true } | { ok: false; error: string };

function refresh(albumId: string) {
  revalidatePath(`/album/${albumId}`);
  revalidatePath("/diary");
  revalidatePath("/");
}

/**
 * Log a listen of an album. Stores your current album score with it so the
 * diary can show how your score changed between listens. A first listen also
 * fills the album's "first listen" date if it's empty.
 */
export async function logListen(input: {
  albumId: string;
  listenedOn: string;
  relisten: boolean;
  note: string | null;
}): Promise<ListenResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to log this listen." };

  const note = input.note?.trim() || null;
  if (!UUID.test(input.albumId)) return { ok: false, error: "This album couldn't be found." };
  if (!isValidListenDate(input.listenedOn)) return { ok: false, error: "Choose a date that isn't in the future." };
  if (note && note.length > 1000) return { ok: false, error: "Keep the note under 1,000 characters." };

  const { data: rating } = await supabase
    .from("ratings")
    .select("overall_rating, first_listen_date")
    .eq("album_id", input.albumId)
    .eq("user_id", user.id)
    .maybeSingle();

  const { error } = await supabase.from("listens").insert({
    user_id: user.id,
    album_id: input.albumId,
    listened_on: input.listenedOn,
    relisten: Boolean(input.relisten),
    note,
    score: rating?.overall_rating ?? null,
  });
  if (error) {
    console.error("Log listen failed", error);
    return { ok: false, error: "Couldn't log this listen. Try again." };
  }

  // Fill "first listen" for a first (non-relisten) log. Only that column is
  // written; the overall score belongs to the database trigger.
  if (!input.relisten) {
    if (rating && !rating.first_listen_date) {
      await supabase
        .from("ratings")
        .update({ first_listen_date: input.listenedOn })
        .eq("album_id", input.albumId)
        .eq("user_id", user.id)
        .is("first_listen_date", null);
    } else if (!rating) {
      await supabase
        .from("ratings")
        .insert({ album_id: input.albumId, user_id: user.id, first_listen_date: input.listenedOn });
    }
  }

  refresh(input.albumId);
  return { ok: true };
}

export async function deleteListen(listenId: string): Promise<ListenResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to remove this listen." };
  if (!UUID.test(listenId)) return { ok: false, error: "This listen couldn't be found." };

  const { data, error } = await supabase
    .from("listens")
    .delete()
    .eq("id", listenId)
    .eq("user_id", user.id)
    .select("album_id")
    .maybeSingle();
  if (error) return { ok: false, error: "Couldn't remove this listen. Try again." };
  if (!data) return { ok: false, error: "This listen was already removed." };

  refresh(data.album_id as string);
  return { ok: true };
}
