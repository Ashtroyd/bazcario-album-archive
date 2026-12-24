"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { TrackEntry } from "@/components/album/types";
import type { ReplayValue } from "@/lib/types";

const REPLAY = new Set(["Low", "Medium", "High", "Very High"]);

export type RatingMetaSaveState = {
  status: "idle" | "success" | "error";
  message: string;
};

/**
 * `replaced`: what the track really held before a score or a clear, which may be newer than what
 * the page showed. Null if it had no score, left out if it isn't known or only details were saved.
 * `cleared`: there was no score left to add a note or replay value to.
 * `savedAt`: when the database had answered. Anything read before it may be out of date.
 */
export type TrackSaveResult = { ok: true; savedAt?: number; replaced?: TrackEntry | null } | { ok: false; savedAt?: number; error: string; cleared?: true };

const COLUMNS = "rating, replay_value, notes";
const toEntry = (row?: { rating: number; replay_value: ReplayValue | null; notes: string | null } | null): TrackEntry | null =>
  row ? { rating: Number(row.rating), replay: row.replay_value, notes: row.notes ?? "" } : null;

/**
 * Saves the current user's rating, replay value and note for a single track. A field
 * missing from the form is left as it is, so a page that has been open a while can't undo
 * a newer change from another device. An empty rating clears all three by deleting the row.
 * The DB trigger recomputes the album's overall_rating automatically.
 */
export async function saveTrackRating(formData: FormData): Promise<TrackSaveResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sign in again to save ratings." };
  // Someone else may have signed in from another tab since the page opened.
  const openedBy = formData.get("user_id");
  if (openedBy !== null && openedBy !== user.id) return { ok: false, error: "You’re signed in as someone else now. Reload the page to score as them." };

  const track_id = String(formData.get("track_id") || "");
  const album_id = String(formData.get("album_id") || "");
  if (!track_id) return { ok: false, error: "This track could not be saved." };

  const ratingRaw = formData.has("rating") ? String(formData.get("rating")).trim() : null;
  let replaced: TrackEntry | null | undefined;
  const details: { replay_value?: ReplayValue | null; notes?: string | null } = {};
  if (formData.has("replay_value")) {
    const replayRaw = String(formData.get("replay_value")).trim();
    details.replay_value = REPLAY.has(replayRaw) ? (replayRaw as ReplayValue) : null;
  }
  if (formData.has("notes")) details.notes = String(formData.get("notes")).trim() || null;

  if (ratingRaw === null) {
    if (Object.keys(details).length === 0) return { ok: false, error: "This track could not be saved." };
    // An update that finds no row isn't an error, so ask which rows it changed.
    const { data, error } = await supabase
      .from("track_ratings")
      .update(details)
      .eq("track_id", track_id)
      .eq("user_id", user.id)
      .select("id");
    if (error) return { ok: false, error: "Your change was not saved." };
    if (data.length === 0) {
      if (album_id) revalidatePath(`/album/${album_id}`);
      return { ok: false, cleared: true, savedAt: Date.now(), error: "This score was cleared somewhere else. Score it again to add a note or replay value." };
    }
  } else if (ratingRaw === "") {
    const { data, error } = await supabase
      .from("track_ratings")
      .delete()
      .eq("track_id", track_id)
      .eq("user_id", user.id)
      .select(COLUMNS);
    if (error) return { ok: false, error: "Your change was not saved." };
    replaced = toEntry(data[0]);
  } else {
    const parsedRating = Number(ratingRaw);
    if (!Number.isFinite(parsedRating)) {
      return { ok: false, error: "Use a score from 0 to 10." };
    }
    const rating = Math.max(0, Math.min(10, parsedRating));
    // Only Undo needs this, so the score is saved even if it can't be read.
    const held = await supabase.from("track_ratings").select(COLUMNS).eq("track_id", track_id).eq("user_id", user.id).maybeSingle();
    if (!held.error) replaced = toEntry(held.data);
    // On a conflict only the columns given here change.
    const { error } = await supabase.from("track_ratings").upsert(
      {
        track_id,
        user_id: user.id,
        rating: Math.round(rating * 100) / 100,
        ...details,
      },
      { onConflict: "track_id,user_id" },
    );
    if (error) return { ok: false, error: "Your change was not saved." };
  }
  const savedAt = Date.now();
  if (album_id) revalidatePath(`/album/${album_id}`);
  return { ok: true, savedAt, replaced };
}

/** Upsert album-level rating metadata (first listen, favorites, notes). */
export async function saveRatingMeta(
  _previousState: RatingMetaSaveState,
  formData: FormData,
): Promise<RatingMetaSaveState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { status: "error", message: "Sign in again to save album details." };
  }

  const album_id = String(formData.get("album_id") || "");
  if (!album_id) {
    return { status: "error", message: "This album could not be saved." };
  }

  const first_listen_date =
    String(formData.get("first_listen_date") || "").trim() || null;
  const favorite_track_id =
    String(formData.get("favorite_track_id") || "").trim() || null;
  const least_favorite_track_id =
    String(formData.get("least_favorite_track_id") || "").trim() || null;
  const notes = String(formData.get("notes") || "").trim() || null;

  const { error } = await supabase.from("ratings").upsert(
    {
      album_id,
      user_id: user.id,
      first_listen_date,
      favorite_track_id,
      least_favorite_track_id,
      notes,
    },
    { onConflict: "album_id,user_id" },
  );
  if (error) {
    return { status: "error", message: "Album details were not saved. Try again." };
  }

  revalidatePath(`/album/${album_id}`);
  return { status: "success", message: "Album details saved." };
}
