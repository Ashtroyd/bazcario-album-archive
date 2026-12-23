import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";
import { acceptFriendInvite } from "@/app/actions/friend-invites";
import { Avatar } from "@/components/Avatar";
import { getSessionUser } from "@/lib/auth";
import { invitePath, isInviteToken, type InviteDetails } from "@/lib/friend-invite";
import { withNext } from "@/lib/safe-path";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> };

const loadInvite = cache(async function loadInvite(token: string): Promise<InviteDetails | null> {
  if (!isInviteToken(token)) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("friend_invite_details", { invite_token: token }).maybeSingle();
  if (error) throw new Error("The invite could not be loaded");
  return data as InviteDetails | null;
});

/** Also the preview people see when the link is pasted into a chat. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const invite = await loadInvite((await params).token).catch(() => null);
  const title = invite ? `${invite.display_name ?? "A friend"} invited you` : "Friend invite";
  const description = "Rate albums track by track and compare scores with friends.";
  return { title, description, robots: { index: false }, referrer: "no-referrer", openGraph: { title, description, siteName: "Album Archive" } };
}

export default async function InvitePage({ params, searchParams }: Props) {
  const [{ token }, { error }] = await Promise.all([params, searchParams]);
  const [invite, user] = await Promise.all([loadInvite(token), getSessionUser()]);

  if (!invite) {
    return (
      <div className="card w-full max-w-sm">
        <h2 className="section-title">This invite has ended</h2>
        <p className="mt-2 text-sm text-muted">The link was replaced or copied incompletely. Ask your friend for their new one.</p>
        <Link href={user ? "/friends" : "/login"} className="btn btn-outline mt-5 w-full">{user ? "Go to friends" : "Sign in"}</Link>
      </div>
    );
  }

  const name = invite.display_name ?? "A friend";
  const next = invitePath(token);
  const title = invite.relation === "self" ? "This is your invite link" : invite.relation === "friends" ? `You and ${name} are friends` : `${name} invited you`;
  const detail = invite.relation === "self"
    ? "Send it to a friend. When they open it and agree, you’ll be friends here."
    : invite.relation === "friends"
      ? "Nothing left to do. Have a look at what they’ve been rating."
      : user
        ? "Become friends to see each other’s scores and compare albums track by track."
        : "Make an account to become friends, see each other’s scores and compare albums track by track.";

  return (
    <div className="card w-full max-w-sm">
      <div className="flex items-center gap-4">
        <div className="shrink-0"><Avatar url={invite.avatar_url} name={name} size={56} /></div>
        <h2 className="line-clamp-3 min-w-0 section-title wrap-anywhere">{title}</h2>
      </div>
      <p className="mt-4 text-sm text-muted">{detail}</p>
      {error && <p role="alert" className="mt-4 border border-accent/40 bg-accent-soft px-3 py-2 text-sm text-accent-ink">That didn&apos;t go through. Try again.</p>}

      <div className="mt-5 space-y-2">
        {invite.relation === "self" ? (
          <Link href="/friends#find-friends" className="btn btn-primary min-h-11 w-full">Go to friends</Link>
        ) : invite.relation === "friends" ? (
          <Link href={`/friends/${invite.inviter_id}`} className="btn btn-primary min-h-11 w-full">See their profile</Link>
        ) : user ? (
          <>
            <form action={acceptFriendInvite}>
              <input type="hidden" name="token" value={token} />
              <button type="submit" className="btn btn-primary min-h-11 w-full">Become friends</button>
            </form>
            <Link href="/" className="btn btn-ghost min-h-11 w-full">Not now</Link>
          </>
        ) : (
          <>
            <Link href={withNext("/signup", next)} className="btn btn-primary min-h-11 w-full">Create an account</Link>
            <Link href={withNext("/login", next)} className="btn btn-outline min-h-11 w-full">I already have one</Link>
          </>
        )}
      </div>
    </div>
  );
}
