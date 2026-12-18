"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { normName, searchAppleArtists, type AppleArtist } from "@/lib/appleMusic";
import { lookupArtistMeta, type ArtistMeta } from "@/lib/musicbrainz";

export type ArtistSearchResult = AppleArtist & { meta: ArtistMeta | null };
export type ArtistActionResult = { ok: true } | { ok: false; error: string };

const APPLE_ID = /^[0-9]{1,20}$/;

function refresh() {
  revalidatePath("/announcements");
  revalidatePath("/activity");
}

export async function searchArtistsAction(query: string): Promise<ArtistSearchResult[]> {
  if (query.trim().length < 2) return [];
  try {
    const artists = await searchAppleArtists(query, 5);
    const metas = await Promise.all(artists.map((a) => lookupArtistMeta(a.name)));
    return artists.map((a, i) => ({ ...a, meta: metas[i] }));
  } catch (err) {
    console.error("Apple Music artist search failed", err);
    return [];
  }
}

export async function followArtist(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const appleArtistId = String(formData.get("apple_artist_id") || "");
  const name = String(formData.get("name") || "").trim().slice(0, 200);
  if (!APPLE_ID.test(appleArtistId) || !name) return;

  // Already following this artist through Spotify: move that follow over
  // rather than adding a second one.
  const { data: mine } = await supabase
    .from("followed_artists")
    .select("id, name, source")
    .eq("user_id", user.id)
    .neq("source", "apple");
  const twin = (mine ?? []).find((f) => normName(f.name) === normName(name));
  if (twin) {
    await supabase
      .from("followed_artists")
      .update({ apple_artist_id: appleArtistId, source: "apple" })
      .eq("id", twin.id)
      .eq("user_id", user.id);
  } else {
    await supabase.from("followed_artists").upsert(
      { user_id: user.id, apple_artist_id: appleArtistId, name, source: "apple" },
      { onConflict: "user_id,apple_artist_id", ignoreDuplicates: true },
    );
  }
  refresh();
}

export async function unfollowArtist(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const id = String(formData.get("id") || "");
  if (!id) return;

  await supabase.from("followed_artists").delete().eq("id", id).eq("user_id", user.id);
  refresh();
}

/** Confirm an Apple Music match for a follow that used Spotify. */
export async function confirmAppleArtist(
  followId: string,
  appleArtistId: string,
): Promise<ArtistActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to update this artist." };
  if (!followId || !APPLE_ID.test(appleArtistId))
    return { ok: false, error: "That Apple Music artist isn't valid." };

  const { error } = await supabase
    .from("followed_artists")
    .update({ apple_artist_id: appleArtistId, source: "apple" })
    .eq("id", followId)
    .eq("user_id", user.id);
  if (error?.code === "23505") {
    // Already following that Apple Music artist on another row: this one is
    // a duplicate.
    await supabase.from("followed_artists").delete().eq("id", followId).eq("user_id", user.id);
  } else if (error) {
    console.error("Confirm Apple Music artist failed", error);
    return { ok: false, error: "Couldn't save that match. Try again." };
  }
  refresh();
  return { ok: true };
}

/** Keep an artist on Spotify (not on Apple Music, or the matches are wrong). */
export async function setArtistReview(
  followId: string,
  source: "spotify" | "spotify_kept",
): Promise<ArtistActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to update this artist." };
  if (!followId || (source !== "spotify" && source !== "spotify_kept"))
    return { ok: false, error: "Couldn't update that artist." };

  const { error } = await supabase
    .from("followed_artists")
    .update({ source })
    .eq("id", followId)
    .eq("user_id", user.id)
    .not("spotify_artist_id", "is", null);
  if (error) {
    console.error("Update artist review failed", error);
    return { ok: false, error: "Couldn't update that artist. Try again." };
  }
  refresh();
  return { ok: true };
}
