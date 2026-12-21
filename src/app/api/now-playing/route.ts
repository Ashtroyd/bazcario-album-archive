import { getFriendsListening } from "@/lib/now-playing-data";
import { createClient } from "@/lib/supabase/server";

/** Refreshes the "Friends are listening" strip on Home. */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(
    { listening: await getFriendsListening(supabase, user.id) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
