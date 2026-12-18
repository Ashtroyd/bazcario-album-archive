"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSameSet } from "@/lib/lists";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ListResult = { ok: true } | { ok: false; error: string };
export type AlbumPick = { id: string; title: string; artist: string; cover_image_url: string | null };

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return { supabase, user };
}

function refresh(listId?: string) {
  revalidatePath("/lists");
  if (listId) revalidatePath(`/lists/${listId}`);
}

/** Bump updated_at so recently edited lists sort first. */
async function touch(supabase: Awaited<ReturnType<typeof createClient>>, listId: string) {
  await supabase.from("album_lists").update({ updated_at: new Date().toISOString() }).eq("id", listId);
}

function cleanTitle(value: unknown): string | null {
  const title = String(value ?? "").trim();
  return title.length >= 1 && title.length <= 120 ? title : null;
}

function cleanDescription(value: unknown): string | null | false {
  const text = String(value ?? "").trim();
  if (!text) return null;
  return text.length <= 2000 ? text : false;
}

export async function createList(formData: FormData) {
  const { supabase, user } = await signedIn();
  if (!user) redirect("/login");
  const title = cleanTitle(formData.get("title"));
  const description = cleanDescription(formData.get("description"));
  if (!title || description === false) {
    redirect(`/lists?error=${encodeURIComponent("Give the list a title (up to 120 characters).")}`);
  }
  const { data, error } = await supabase
    .from("album_lists")
    .insert({ user_id: user.id, title, description, ranked: formData.get("ranked") !== "off" })
    .select("id")
    .single();
  if (error || !data) redirect(`/lists?error=${encodeURIComponent("Couldn't create the list. Try again.")}`);
  refresh();
  redirect(`/lists/${data.id}`);
}

export async function updateList(
  listId: string,
  input: { title: string; description: string | null; ranked: boolean },
): Promise<ListResult> {
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to edit this list." };
  const title = cleanTitle(input.title);
  const description = cleanDescription(input.description);
  if (!UUID.test(listId)) return { ok: false, error: "This list couldn't be found." };
  if (!title) return { ok: false, error: "Give the list a title (up to 120 characters)." };
  if (description === false) return { ok: false, error: "Keep the description under 2,000 characters." };
  const { error } = await supabase
    .from("album_lists")
    .update({ title, description, ranked: Boolean(input.ranked), updated_at: new Date().toISOString() })
    .eq("id", listId)
    .eq("user_id", user.id);
  if (error) return { ok: false, error: "Couldn't save the list. Try again." };
  refresh(listId);
  return { ok: true };
}

export async function deleteList(listId: string): Promise<ListResult> {
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to delete this list." };
  if (!UUID.test(listId)) return { ok: false, error: "This list couldn't be found." };
  const { error } = await supabase.from("album_lists").delete().eq("id", listId).eq("user_id", user.id);
  if (error) return { ok: false, error: "Couldn't delete the list. Try again." };
  refresh(listId);
  return { ok: true };
}

/** Albums in the archive whose title or artist contains the query. */
export async function searchAlbumsForList(query: string): Promise<AlbumPick[]> {
  const { supabase, user } = await signedIn();
  const q = query.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
  if (!user || q.length < 2) return [];
  const cols = "id, title, artist, cover_image_url";
  const [byTitle, byArtist] = await Promise.all([
    supabase.from("albums").select(cols).ilike("title", `%${q}%`).order("title").limit(10),
    supabase.from("albums").select(cols).ilike("artist", `%${q}%`).order("title").limit(10),
  ]);
  const seen = new Set<string>();
  const picks: AlbumPick[] = [];
  for (const row of [...(byTitle.data ?? []), ...(byArtist.data ?? [])] as AlbumPick[]) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    picks.push(row);
  }
  return picks.slice(0, 12);
}

export async function addAlbumToList(listId: string, albumId: string): Promise<ListResult> {
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to edit this list." };
  if (!UUID.test(listId) || !UUID.test(albumId)) return { ok: false, error: "That album couldn't be added." };
  const { data: last } = await supabase
    .from("album_list_items")
    .select("position")
    .eq("list_id", listId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase
    .from("album_list_items")
    .insert({ list_id: listId, album_id: albumId, position: (Number(last?.position) || 0) + 1 });
  if (error?.code === "23505") return { ok: false, error: "That album is already on this list." };
  if (error) return { ok: false, error: "Couldn't add that album. Try again." };
  await touch(supabase, listId);
  refresh(listId);
  return { ok: true };
}

export async function removeListItem(listId: string, itemId: string): Promise<ListResult> {
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to edit this list." };
  if (!UUID.test(listId) || !UUID.test(itemId)) return { ok: false, error: "That album couldn't be removed." };
  const { error } = await supabase.from("album_list_items").delete().eq("id", itemId).eq("list_id", listId);
  if (error) return { ok: false, error: "Couldn't remove that album. Try again." };
  await touch(supabase, listId);
  refresh(listId);
  return { ok: true };
}

/** Save a new order: `itemIds` must be exactly the list's current items. */
export async function reorderList(listId: string, itemIds: string[]): Promise<ListResult> {
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to edit this list." };
  if (!UUID.test(listId)) return { ok: false, error: "This list couldn't be found." };
  const { data: current, error: readError } = await supabase
    .from("album_list_items")
    .select("id, position")
    .eq("list_id", listId);
  if (readError) return { ok: false, error: "Couldn't save the new order. Try again." };
  const ids = (current ?? []).map((row) => row.id as string);
  if (!isSameSet(ids, itemIds)) return { ok: false, error: "The list changed. Reload and try again." };

  const positions = new Map((current ?? []).map((row) => [row.id as string, Number(row.position)]));
  const changed = itemIds.map((id, i) => ({ id, position: i + 1 })).filter((row) => positions.get(row.id) !== row.position);
  const results = await Promise.all(
    changed.map((row) =>
      supabase.from("album_list_items").update({ position: row.position }).eq("id", row.id).eq("list_id", listId),
    ),
  );
  if (results.some((r) => r.error)) return { ok: false, error: "Couldn't save the new order. Try again." };
  await touch(supabase, listId);
  refresh(listId);
  return { ok: true };
}

export async function setListItemNote(listId: string, itemId: string, note: string): Promise<ListResult> {
  const { supabase, user } = await signedIn();
  if (!user) return { ok: false, error: "Sign in again to edit this list." };
  const text = note.trim() || null;
  if (!UUID.test(listId) || !UUID.test(itemId)) return { ok: false, error: "That note couldn't be saved." };
  if (text && text.length > 500) return { ok: false, error: "Keep the note under 500 characters." };
  const { error } = await supabase.from("album_list_items").update({ note: text }).eq("id", itemId).eq("list_id", listId);
  if (error) return { ok: false, error: "Couldn't save the note. Try again." };
  refresh(listId);
  return { ok: true };
}
