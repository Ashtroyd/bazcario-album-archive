import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListeningYear } from "./listening";
import { paginate } from "./paginate";

type ArchiveAlbum = { id: string; title: string; artist: string; cover_image_url: string | null };

/** Your own listening for one year, and the archive's albums to link it to. Throws if it can't be read. */
export async function loadListening(client: SupabaseClient, year: number): Promise<{ listening: ListeningYear; archive: ArchiveAlbum[] }> {
  const signal = () => AbortSignal.timeout(8000);
  const [listening, archive] = await Promise.all([
    client.rpc("my_listening", { p_year: year }).abortSignal(signal()),
    paginate<ArchiveAlbum>((from, to) =>
      client.from("albums").select("id, title, artist, cover_image_url").order("id").range(from, to).abortSignal(signal())),
  ]);
  if (listening.error) throw listening.error;
  return { listening: listening.data as ListeningYear, archive };
}
