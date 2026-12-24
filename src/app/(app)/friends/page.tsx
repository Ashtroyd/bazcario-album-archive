import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { AddFriendSearch, type FriendLink } from "@/components/AddFriendSearch";
import { FriendsLists, type FriendshipRow } from "@/components/FriendsLists";
import { InviteLinkCard } from "@/components/InviteLinkCard";
import { FriendsHub, LatestScores } from "@/components/FriendsHub";
import { IconUserPlus } from "@/components/icons";
import { PageHeader } from "@/components/ui/PageHeader";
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
       requester:profiles!friendships_user_id_fkey(id, display_name, avatar_url),
       recipient:profiles!friendships_friend_id_fkey(id, display_name, avatar_url)`,
    )
    .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  const rows = (data ?? []) as unknown as FriendshipRow[];
  const people = rows.filter((row) => row.status === "accepted").map((row) => {
    const person = row.user_id === user.id ? row.recipient : row.requester;
    return { id: row.user_id === user.id ? row.friend_id : row.user_id, name: person?.display_name ?? "Friend", avatar: person?.avatar_url ?? null };
  });
  const links = Object.fromEntries(rows.map((row): [string, FriendLink] => {
    const mine = row.user_id === user.id;
    return [mine ? row.friend_id : row.user_id, row.status === "accepted" ? "friends" : mine ? "sent" : "asked"];
  }));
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
  const find = (
    <section id="find-friends" aria-labelledby="find-friends-title" className="scroll-mt-6">
      <h2 id="find-friends-title" className="mb-3 section-title">Add Friends</h2>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-2">
        <InviteLinkCard initialToken={(invite?.token as string | undefined) ?? null} origin={await requestOrigin()} />
        <AddFriendSearch links={links} />
      </div>
    </section>
  );
  const lists = error ? <p role="status" data-tone="bad" className="notice">Your friends couldn&apos;t load. Reload to try again.</p> : <FriendsLists rows={rows} meId={user.id} insights={hub.insights} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Friends"
        actions={people.length ? <a href="#find-friends" aria-label="Add friends" title="Add friends" className="btn-round"><IconUserPlus size={20} /></a> : null}
      />
      {insightsUnavailable && <p role="status" className="notice">Scores and suggestions couldn&apos;t load. Reload to try again.</p>}
      {people.length ? (
        <>
          <div id="your-friends" className="grid scroll-mt-6 grid-cols-1 items-start gap-8 lg:grid-cols-2">
            {lists}
            <LatestScores recent={hub.recent} />
          </div>
          <FriendsHub data={hub} savedQueue={savedQueue} />
          {find}
          <p className="px-4 text-xs text-muted">Based on ratings your friends share with you.</p>
        </>
      ) : (
        <>
          {rows.length > 0 || error ? <div id="your-friends" className="max-w-xl">{lists}</div> : null}
          <div className="card flex flex-col items-center gap-1 py-8 text-center">
            <IconUserPlus size={34} className="mb-2 text-accent" />
            <h2 className="section-title">No Friends Yet</h2>
            <p className="max-w-sm text-sm text-muted">Add someone to compare scores track by track and find albums through them.</p>
          </div>
          {find}
        </>
      )}
    </div>
  );
}
