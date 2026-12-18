/* eslint-disable @typescript-eslint/no-explicit-any */
// Loosely typed around the untyped Supabase client (see lib/supabase/*).

export type FriendProfile = { name: string | null; avatar: string | null; hidden: boolean };

/**
 * Names, avatars and the "hide my activity" setting for a set of users.
 * Falls back to "nobody hidden" if the column doesn't exist yet.
 */
export async function getFriendProfiles(
  supabase: any,
  ids: string[],
): Promise<Map<string, FriendProfile>> {
  const out = new Map<string, FriendProfile>();
  if (ids.length === 0) return out;
  const first = await supabase
    .from("profiles")
    .select("id, display_name, avatar_url, hide_activity")
    .in("id", ids);
  const rows = first.error
    ? (await supabase.from("profiles").select("id, display_name, avatar_url").in("id", ids)).data
    : first.data;
  for (const p of rows ?? []) {
    out.set(p.id, { name: p.display_name ?? null, avatar: p.avatar_url ?? null, hidden: p.hide_activity === true });
  }
  return out;
}
