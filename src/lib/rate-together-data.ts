import type { SupabaseClient } from "@supabase/supabase-js";
import { isMissingFromDatabase } from "./album-sends";
import { toPairing, type Pairing, type PairingRow } from "./rate-together";

/**
 * Your pairings and invites, or only those on one album. The database returns
 * only what you may know. Null if the database doesn't have Rate Together yet.
 */
export async function findPairings(client: SupabaseClient, albumId?: string): Promise<Pairing[] | null> {
  const { data, error } = await client.rpc("my_rate_together", albumId ? { target_album: albumId } : {});
  if (error) {
    if (isMissingFromDatabase(error)) return null;
    console.error("Loading pairings failed", error);
    return [];
  }
  return ((data ?? []) as PairingRow[]).map(toPairing);
}

/** The same, as an empty list when it isn't there yet. */
export async function loadPairings(client: SupabaseClient, albumId?: string): Promise<Pairing[]> {
  return (await findPairings(client, albumId)) ?? [];
}
