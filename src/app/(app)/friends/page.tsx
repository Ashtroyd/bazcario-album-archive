import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AddFriendSearch } from "@/components/AddFriendSearch";
import { FriendsLists, type FriendshipRow } from "@/components/FriendsLists";
import { InviteLinkCard } from "@/components/InviteLinkCard";
import { FriendsHub } from "@/components/FriendsHub";
import { buildFriendsHub } from "@/lib/friends-hub";
import { loadHubRatings } from "@/lib/friends-hub-data";
import { requestOrigin } from "@/lib/request-origin";
import { loadListeningQueue } from "@/lib/listening-queue-data";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Friends" };

export default async function FriendsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const queuePromise = loadListeningQueue(supabase, user.id).catch(() => []);
  const invitePromise = supabase.from("friend_invites").select("token").eq("user_id", user.id).maybeSingle();
  const { data, error } = await supabase
    .from("friendships")
    .select(
      `id, user_id, friend_id, status, created_at,
       requester:profiles!friendships_user_id_fkey(id, display_name, avatar_url, email),
       recipient:profiles!friendships_friend_id_fkey(id, display_name, avatar_url, email)`,
    )
    .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as unknown as FriendshipRow[];
  const people = rows.filter((row) => row.status === "accepted").map((row) => {
    const person = row.user_id === user.id ? row.recipient : row.requester;
    return { id: row.user_id === user.id ? row.friend_id : row.user_id, name: person?.display_name ?? "Friend", avatar: person?.avatar_url ?? null };
  });
  let hub = buildFriendsHub(people, [], []);
  let insightsUnavailable = false;
  if (people.length) {
    try {
      const [mine, theirs] = await Promise.all([loadHubRatings(supabase, [user.id]), loadHubRatings(supabase, people.map((person) => person.id))]);
      hub = buildFriendsHub(people, mine, theirs);
    } catch {
      insightsUnavailable = true;
      console.error(JSON.stringify({ event: "friends_hub_load_failed" }));
    }
  }

  const savedQueue = Object.fromEntries((await queuePromise).map((row) => [row.album_id, row.status]));
  const { data: invite } = await invitePromise;
  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><h1 className="page-title">Friends</h1><p className="mt-1 text-sm text-muted">Good records. Familiar faces. A few differences of opinion.</p></div>
        <div className="flex flex-wrap gap-2"><a href="#your-friends" className="btn btn-ghost">Your circle · {people.length}</a>{rows.some((row) => row.status === "pending" && row.friend_id === user.id) && <a href="#your-friends" className="btn btn-primary">Friend requests</a>}<a href="#find-friends" className="btn btn-outline">Add a friend</a></div>
      </header>
      <FriendsHub data={hub} friendCount={people.length} unavailable={insightsUnavailable} savedQueue={savedQueue} />
      <div id="your-friends" className="scroll-mt-24 space-y-4">
        {error ? <p role="status" className="text-sm text-accent">Your friends couldn&apos;t load. Reload to try again.</p> : <FriendsLists rows={rows} meId={user.id} insights={hub.insights} />}
      </div>
      <section id="find-friends" className="grid scroll-mt-24 grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <InviteLinkCard initialToken={(invite?.token as string | undefined) ?? null} origin={await requestOrigin()} />
        <AddFriendSearch />
      </section>
    </div>
  );
}
