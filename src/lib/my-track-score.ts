import type { TrackEntry } from "@/components/album/types";

/** Whether this browser is still signed in as this person. */
export async function signedInAs(userId: string): Promise<boolean> {
  const { createClient } = await import("./supabase/client");
  const { data } = await createClient().auth.getSession();
  return data.session?.user.id === userId;
}

/** What the server holds for your score on a track right now. Throws if it can't be read. */
export async function readMyScore(trackId: string, userId: string): Promise<TrackEntry> {
  // Loaded when it's first needed: the album page doesn't use it otherwise.
  const { createClient } = await import("./supabase/client");
  const supabase = createClient();
  // Signed out, every row is hidden, which would look like a cleared score.
  const { data: auth } = await supabase.auth.getSession();
  if (auth.session?.user.id !== userId) throw new Error("Not signed in");
  const { data, error } = await supabase.from("track_ratings").select("rating, replay_value, notes").eq("track_id", trackId).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return { rating: data?.rating ?? null, replay: data?.replay_value ?? null, notes: data?.notes ?? "" };
}
