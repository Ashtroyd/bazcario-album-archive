import { redirect } from "next/navigation";
import { AccountMenu, AccountProvider } from "@/components/AccountMenu";
import { AppNav, type SidebarFriend } from "@/components/AppNav";
import { BottomNav } from "@/components/BottomNav";
import { CoverFlight } from "@/components/CoverFlight";
import { FeatureTour } from "@/components/FeatureTour";
import { KeptScoresToast } from "@/components/KeptScoresToast";
import { TourStarter } from "@/components/TourStarter";
import { UnreadProvider } from "@/components/UnreadBadge";
import { getMyProfile, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getUnreadCount } from "@/lib/notifications";

type Person = { id: string; display_name: string | null; avatar_url: string | null };

/** A few names for the sidebar. RLS limits these rows to your own friendships. */
async function sidebarFriends(supabase: Awaited<ReturnType<typeof createClient>>, me: string): Promise<SidebarFriend[]> {
  const { data } = await supabase
    .from("friendships")
    .select("requester:profiles!friendships_user_id_fkey(id, display_name, avatar_url), recipient:profiles!friendships_friend_id_fkey(id, display_name, avatar_url)")
    .eq("status", "accepted")
    .or(`user_id.eq.${me},friend_id.eq.${me}`)
    .limit(50);
  return ((data ?? []) as unknown as { requester: Person | null; recipient: Person | null }[])
    .map((row) => (row.requester?.id === me ? row.recipient : row.requester))
    .filter((person): person is Person => person != null)
    .map((person) => ({ id: person.id, name: person.display_name?.trim() || "Friend", avatar: person.avatar_url }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 6);
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const supabase = await createClient();
  // Not awaited: the page shows first, then the badge and the sidebar's friends.
  const unread = { at: new Date().getTime(), count: getUnreadCount(supabase, user.id).catch(() => 0) };
  const friends = sidebarFriends(supabase, user.id).catch(() => []);
  const profile = await getMyProfile();
  if (!profile) redirect("/login");

  return (
    <AccountProvider account={{ display_name: profile.display_name, avatar_url: profile.avatar_url }}>
      <UnreadProvider unread={unread}>
        <div className="flex min-h-dvh">
          <a
            href="#main-content"
            className="fixed top-[calc(env(safe-area-inset-top)+0.5rem)] left-2 z-[100] -translate-y-32 rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper transition-transform focus-visible:translate-y-0"
          >
            Skip to content
          </a>
          <AppNav friends={friends} />
          <main
            id="main-content"
            tabIndex={-1}
            className="min-w-0 flex-1 px-(--gutter) pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(var(--tabbar-space)+1rem)] outline-none lg:pt-6"
          >
            <div className="account-spare flex justify-end lg:hidden">
              <AccountMenu className="z-20" />
            </div>
            <div className="mx-auto w-full max-w-[75rem] min-w-0">{children}</div>
          </main>
          {/* Keeps scrolled content from running into the clock. No height without a notch. */}
          <div
            aria-hidden
            className="pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(env(safe-area-inset-top)*1.2)] bg-linear-to-b from-paper from-45% to-transparent lg:hidden"
          />
          <BottomNav />
          <KeptScoresToast key={user.id} userId={user.id} />
          <CoverFlight />
          <TourStarter />
          <FeatureTour />
        </div>
      </UnreadProvider>
    </AccountProvider>
  );
}
