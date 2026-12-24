/** Rules and types for Rate Together. The database does the hiding; nothing here is a safeguard. */

export const INVITES_PER_DAY = 10;

/**
 * Where a pairing stands for the person looking.
 * private: the friend has gone Private, so nothing else is known.
 */
export type PairingStatus = "pending" | "declined" | "scoring" | "revealed" | "left" | "private";

export type Pairing = {
  id: string;
  album: { id: string; title: string; artist: string; cover: string | null };
  friend: { id: string; name: string; avatar: string | null };
  /** False after unfriending: only returned then if the other profile is public. */
  isFriend: boolean;
  /** True if you sent the invite. */
  invitedByMe: boolean;
  status: PairingStatus;
  /** Who left, when status is "left". Null if the friendship ended. */
  leftBy: "me" | "them" | null;
  /** The friend's profile is Private now. A pending invite can't be accepted while it is. */
  friendIsPrivate: boolean;
  /** Only known while scoring: "Finished" or "Still scoring". */
  friendFinished: boolean | null;
  iFinished: boolean;
  /** Their scores, notes, listens and comments on this album are hidden from you now. */
  hidden: boolean;
  /** For a pending invite: someone has scored a track, so "can't be unseen" applies. */
  alreadyScored: boolean;
  /** When what you see last changed. */
  at: string;
  /** When that was someone else's doing; null when it was yours. */
  newsAt: string | null;
};

/** A pairing as a row in Updates. */
export type PairingItem = Pairing & { unread: boolean };

export type PairingRow = {
  id: string;
  album_id: string;
  album_title: string;
  album_artist: string;
  album_cover: string | null;
  other_id: string;
  other_name: string | null;
  other_avatar: string | null;
  is_friend: boolean;
  i_invited: boolean;
  status: PairingStatus;
  left_by: "me" | "them" | null;
  other_private: boolean;
  other_finished: boolean | null;
  my_finished: boolean;
  hidden: boolean | null;
  already_scored: boolean | null;
  changed_at: string;
  news_at: string | null;
};

export function toPairing(row: PairingRow): Pairing {
  return {
    id: row.id,
    album: { id: row.album_id, title: row.album_title, artist: row.album_artist, cover: row.album_cover },
    friend: { id: row.other_id, name: row.other_name?.trim() || "Someone", avatar: row.other_avatar },
    isFriend: row.is_friend,
    invitedByMe: row.i_invited,
    status: row.status,
    leftBy: row.left_by,
    friendIsPrivate: row.other_private,
    friendFinished: row.other_finished,
    iFinished: row.my_finished,
    hidden: row.hidden === true,
    alreadyScored: row.already_scored === true,
    at: row.changed_at,
    newsAt: row.news_at,
  };
}

const time = (at: string) => new Date(at).getTime();

/** Rows for Updates, newest first. People who are no longer friends are left out. */
export function toPairingItems(pairings: Pairing[], seenTs: number): PairingItem[] {
  return pairings
    .filter((p) => p.isFriend)
    .map((p) => ({ ...p, unread: p.newsAt != null && time(p.newsAt) > seenTs }))
    .sort((a, b) => time(b.at) - time(a.at) || a.id.localeCompare(b.id));
}

/** One per pairing at most, however much happened since the last visit. */
export function countUnreadPairings(pairings: Pairing[], seenTs: number): number {
  return toPairingItems(pairings, seenTs).filter((p) => p.unread).length;
}

const started = (p: Pick<Pairing, "status">) => p.status !== "pending" && p.status !== "declined";

/**
 * Whether a friend's score on an album should get no "rated" or "disagrees"
 * update of its own, because the pairing's row says it.
 */
export function ratingCoveredByPairing(pairings: Pairing[], friendId: string, albumId: string): boolean {
  return pairings.some((p) => started(p) && p.friend.id === friendId && p.album.id === albumId);
}

/**
 * Whether a friend's comment was written before their pairing with you ended.
 * Those all appear at once when it does, which is one piece of news, not many.
 */
export function commentCoveredByPairing(pairings: Pairing[], friendId: string, albumId: string, writtenAt: string): boolean {
  return pairings.some(
    (p) =>
      started(p) && p.friend.id === friendId && p.album.id === albumId &&
      (p.status !== "revealed" && p.status !== "left" ? true : time(writtenAt) <= time(p.at)),
  );
}

/** What to say where this person's scores would be, or null when nothing is hidden. */
export function hiddenText(pairing: Pick<Pairing, "hidden" | "status" | "friendIsPrivate"> | null | undefined): string | null {
  if (!pairing || !started(pairing)) return null;
  if (pairing.friendIsPrivate) return "Private";
  if (!pairing.hidden) return null;
  return pairing.status === "left" ? "Hidden until you finish" : "Hidden until you both finish";
}

/** What a friend's row in the invite sheet offers. */
export type InviteState =
  | { kind: "available" }
  /** You invited them: can be cancelled. */
  | { kind: "invited"; pairingId: string }
  /** They invited you: accept or decline. */
  | { kind: "invited_you"; pairingId: string }
  | { kind: "scoring"; pairingId: string }
  | { kind: "revealed"; pairingId: string }
  | { kind: "left"; pairingId: string }
  /** They declined your invite: only they can ask now. */
  | { kind: "declined" }
  /** Their profile is Private. */
  | { kind: "private" }
  /** You have both scored every track: offer Compare. */
  | { kind: "both_finished" };

export type InviteFriend = {
  id: string;
  name: string;
  avatar: string | null;
  state: InviteState;
  /** They or you have scored a track, so say "Scores you've already seen can't be unseen." */
  alreadyScored: boolean;
};

type Person = { id: string; display_name: string | null; avatar_url: string | null; visibility: string };
export type InviteFriendshipRow = { user_id: string; requester: Person | null; recipient: Person | null };
export type ScoredTrackRow = { scores: { user_id: string }[] | null };

/** Friends A to Z, each with what can be done about them on one album. */
export function toInviteFriends(friendships: InviteFriendshipRow[], me: string, pairings: Pairing[], tracks: ScoredTrackRow[]): InviteFriend[] {
  const counts = new Map<string, number>();
  for (const track of tracks) for (const { user_id } of track.scores ?? []) counts.set(user_id, (counts.get(user_id) ?? 0) + 1);
  const finished = (id: string) => tracks.length > 0 && counts.get(id) === tracks.length;
  const byFriend = new Map(pairings.map((p) => [p.friend.id, p]));

  const state = (person: Person): InviteState => {
    const pairing = byFriend.get(person.id);
    switch (pairing?.status) {
      case "scoring":
      case "revealed":
      case "left":
        return { kind: pairing.status, pairingId: pairing.id };
      case "pending":
        return { kind: pairing.invitedByMe ? "invited" : "invited_you", pairingId: pairing.id };
    }
    if (person.visibility === "private") return { kind: "private" };
    if (pairing?.status === "declined" && pairing.invitedByMe) return { kind: "declined" };
    return finished(me) && finished(person.id) ? { kind: "both_finished" } : { kind: "available" };
  };

  const friends = new Map<string, InviteFriend>();
  for (const row of friendships) {
    const person = row.user_id === me ? row.recipient : row.requester;
    if (!person) continue;
    friends.set(person.id, {
      id: person.id,
      name: person.display_name?.trim() || "Someone",
      avatar: person.avatar_url,
      state: state(person),
      alreadyScored: counts.has(me) || counts.has(person.id),
    });
  }
  return [...friends.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

/**
 * Why something was refused, for the page to act on and to word (see rate-together-text.ts).
 * "changed": the invite or pairing isn't as it was, so load the sheet or row again.
 */
export type RateTogetherReason =
  | "signed_out" | "not_friends" | "you_are_private" | "friend_is_private" | "no_album" | "no_tracks" | "both_finished"
  | "declined" | "they_invited_you" | "limit" | "changed" | "other";

const REASONS: Record<string, RateTogetherReason> = {
  signed_out: "signed_out",
  not_friends: "not_friends",
  you_are_private: "you_are_private",
  friend_is_private: "friend_is_private",
  no_album: "no_album",
  no_tracks: "no_tracks",
  both_finished: "both_finished",
  declined: "declined",
  they_invited_you: "they_invited_you",
  already_paired: "changed",
  no_invite: "changed",
  daily_limit: "limit",
};

/** The reason behind a code the database raised. The raw error never shows. */
export function rateTogetherReason(error: { message?: string }): RateTogetherReason {
  return REASONS[error.message ?? ""] ?? "other";
}
