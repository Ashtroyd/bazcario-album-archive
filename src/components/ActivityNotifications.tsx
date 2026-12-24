import Link from "next/link";
import { AlbumScore, albumScore } from "@/components/AlbumScore";
import { Avatar } from "@/components/Avatar";
import { CoverImage } from "@/components/CoverImage";
import { FriendRequestActions } from "@/components/FriendRequestActions";
import { IconBell, IconComment, IconStar, IconUsers } from "@/components/icons";
import { NewDot } from "@/components/NewDot";
import { PairInvites } from "@/components/PairInvites";
import { SentAlbums } from "@/components/SentAlbums";
import { UnreadSeen } from "@/components/UnreadBadge";
import { getNotifications, type NotifItem } from "@/lib/notifications";
import type { PairingItem } from "@/lib/rate-together";
import { updateText } from "@/lib/rate-together-text";
import { createClient } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/utils";

type Recent = { at: string } & ({ pairing: PairingItem } | { item: NotifItem });

const awaitsYou = (p: PairingItem) => p.status === "pending" && !p.invitedByMe;

/** What happened with an album you and a friend rate together. */
function PairingRow({ pairing }: { pairing: PairingItem }) {
  const { before, after, second, href } = updateText(pairing);
  return (
    <li data-pair={pairing.id}>
      <Link href={href} data-pair-name="" className="list-row flex-wrap">
        <span className="relative shrink-0">
          <NewDot unread={pairing.unread} />
          <Avatar url={pairing.friend.avatar} name={pairing.friend.name} size={44} />
          <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-surface text-body"><IconUsers size={13} /></span>
        </span>
        <span className="min-w-20 flex-1 wrap-anywhere">
          <span className="block text-sm">{before} <span className="font-semibold">{pairing.album.title}</span>{after ? ` ${after}` : ""}</span>
          {second ? <span className="block text-sm text-muted">{second}</span> : null}
          <span className="block text-xs text-muted">{timeAgo(pairing.at)}</span>
        </span>
        {pairing.album.cover ? <CoverImage url={pairing.album.cover} alt="" className="size-11 shrink-0" /> : null}
      </Link>
    </li>
  );
}

export async function ActivityNotifications({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { requests, sent, pairings, items } = await getNotifications(supabase, userId);
  // The badge counts every pairing with news, so none is left out here.
  const recent: Recent[] = [
    ...pairings.filter((p) => !awaitsYou(p)).map((pairing) => ({ at: pairing.at, pairing })),
    ...items.map((item) => ({ at: item.at, item })),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const seenAt = new Date();
  const { error: notMarked } = await supabase
    .from("profiles")
    .update({ last_seen_notifications: seenAt.toISOString() })
    .eq("id", userId);

  const caughtUp = (
    <div className="card flex flex-col items-center gap-1 py-10 text-center">
      <IconBell size={34} className="mb-2 text-accent" />
      <h2 className="section-title">All Caught Up</h2>
      <p className="max-w-sm text-sm text-balance text-muted">Friend requests, albums sent to you, invites to rate together, comments, reactions and scores to compare will show here.</p>
    </div>
  );

  return (
    <div id="updates" tabIndex={-1} className="space-y-8 outline-none">
      {notMarked ? null : <UnreadSeen left={requests.length} at={seenAt.getTime()} />}
      {requests.length > 0 ? (
        <section>
          <h2 className="mb-3 section-title">Friend Requests</h2>
          <ul className="list-group [--row-inset:4.5rem]">
            {requests.map((request) => (
              <li key={request.id} className="list-row flex-wrap">
                <Avatar url={request.requester.avatar} name={request.requester.name} size={44} />
                <span className="min-w-20 flex-1">
                  <span className="block font-semibold wrap-anywhere">{request.requester.name ?? "Someone"}</span>
                  <span className="block text-xs text-muted">{timeAgo(request.at)}</span>
                </span>
                <FriendRequestActions requestId={request.id} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <PairInvites items={pairings.filter(awaitsYou).map((p) => ({ ...p, ago: timeAgo(p.at) }))} />

      {/* Always here, so Undo survives dismissing the last one. */}
      <SentAlbums
        items={sent.map((item) => ({ ...item, ago: timeAgo(item.at) }))}
        empty={requests.length === 0 && items.length === 0 && pairings.length === 0 ? caughtUp : null}
      />

      {recent.length > 0 ? (
        <section>
          <h2 className="mb-3 section-title">Recent</h2>
          <ul className="list-group [--row-inset:4.5rem]">
            {recent.map((entry) => {
              if ("pairing" in entry) return <PairingRow key={entry.pairing.id} pairing={entry.pairing} />;
              const notification = entry.item;
              const album = <span className="font-semibold">{notification.album?.title}</span>;
              const scored = notification.kind === "compare" || notification.kind === "disagree";
              return (
                <li key={notification.id}>
                  <Link
                    href={scored && notification.album
                      ? `/album/${notification.album.id}/compare/${notification.actor.id}`
                      : notification.album ? `/album/${notification.album.id}` : "/"}
                    className="list-row"
                  >
                    <span className="relative shrink-0">
                      <NewDot unread={notification.unread} />
                      <Avatar url={notification.actor.avatar} name={notification.actor.name} size={44} />
                      <span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-surface text-body">
                        {notification.kind === "reaction" ? (
                          <span aria-hidden className="text-[0.6875rem] leading-none">{notification.emoji}</span>
                        ) : notification.kind === "comment" ? <IconComment size={13} /> : <IconStar size={13} />}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm">
                        <span className="font-semibold">{notification.actor.name ?? "A friend"}</span>{" "}
                        {notification.kind === "comment" ? (
                          notification.trackName
                            ? <>commented on <span className="font-semibold">{notification.trackName}</span> from {album}</>
                            : <>commented on {album}</>
                        ) : notification.kind === "reaction" ? (
                          <>reacted {notification.emoji} to your {notification.reactedTo === "listen" ? "listen of" : "rating of"} {album}</>
                        ) : notification.kind === "disagree" ? (
                          <>disagrees with your {albumScore(notification.myScore)} for {album}</>
                        ) : (
                          <>rated {album}</>
                        )}
                      </span>
                      {notification.text ? <span className="block truncate text-sm text-muted">&ldquo;{notification.text}&rdquo;</span> : null}
                      <span className="block text-xs text-muted">{timeAgo(notification.at)}</span>
                    </span>
                    {scored && notification.score != null ? <AlbumScore score={notification.score} className="text-lg" /> : null}
                    {notification.album?.cover ? (
                      <CoverImage url={notification.album.cover} alt="" className="size-11 shrink-0" />
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
