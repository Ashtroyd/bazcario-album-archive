import type { Metadata } from "next";
import { ActivityFeed } from "@/components/ActivityFeed";
import { ActivityNotifications } from "@/components/ActivityNotifications";
import { ActivityReleases } from "@/components/ActivityReleases";
import { ActivityTabs, type ActivityView } from "@/components/ActivityTabs";
import { getFriendActivity } from "@/lib/activity";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Activity" };

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const active: ActivityView =
    view === "releases" ? "releases" : view === "friends" ? "friends" : "notifications";
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">Activity</h1>
          <p className="text-sm text-muted">
            {active === "notifications"
              ? "Friend requests, comments, reactions, and ratings worth comparing."
              : active === "friends"
                ? "What your friends are rating and listening to."
                : "New music from the artists you follow."}
          </p>
        </div>
        <ActivityTabs active={active} />
      </div>

      {active === "releases" ? (
        <ActivityReleases userId={user!.id} />
      ) : active === "friends" ? (
        <FriendsFeed userId={user!.id} />
      ) : (
        <ActivityNotifications userId={user!.id} />
      )}
    </div>
  );
}

async function FriendsFeed({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("friendships")
    .select("user_id, friend_id")
    .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
    .eq("status", "accepted");
  const friendIds = (data ?? []).map((f) => (f.user_id === userId ? f.friend_id : f.user_id)) as string[];
  const items = await getFriendActivity(supabase, userId, friendIds, 50);
  return <ActivityFeed items={items} title="From friends" />;
}
