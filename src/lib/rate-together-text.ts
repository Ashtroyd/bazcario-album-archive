/** What Rate Together says. Names are the friend's. */
import { INVITES_PER_DAY, type Pairing, type RateTogetherReason } from "./rate-together";

export const TERMS =
  "You won’t see each other’s scores, notes or comments on this album until you’ve both scored every track. If one of you leaves, you’ll each need to finish it to see the other’s.";
/** Added when either person has scored a track already. */
export const SEEN = "Scores you’ve already seen can’t be unseen.";

export type PairAction = "accept" | "decline" | "cancel" | "leave";

const NOT_DONE: Record<PairAction | "invite", string> = {
  invite: "The invite wasn’t sent.",
  accept: "The invite wasn’t accepted.",
  decline: "The invite wasn’t declined.",
  cancel: "The invite wasn’t cancelled.",
  leave: "You haven’t left.",
};

/** Why it didn't work, or null when loading the list or row again says it all. */
export function failureText(action: PairAction | "invite", reason: RateTogetherReason, name: string): string | null {
  switch (reason) {
    case "signed_out":
      return "Sign in again to rate together.";
    case "limit":
      return `You can send ${INVITES_PER_DAY} invites a day. This one wasn’t sent.`;
    case "not_friends":
      return action === "invite" ? "You’re no longer friends, so the invite wasn’t sent." : "You’re no longer friends.";
    case "friend_is_private":
      return `${name}’s ratings are private, so this can’t start.`;
    case "both_finished":
      return "You’ve both finished this album. Compare your scores instead.";
    case "you_are_private":
      // The invite sheet says this in place of its list.
      return action === "invite" ? null : "Your ratings are private. Change that in your profile to accept.";
    case "no_album":
      return "This album is no longer in the archive.";
    case "no_tracks":
      return "This album has no tracks to score.";
    case "declined":
    case "they_invited_you":
      return null;
    case "changed":
      return action === "accept" || action === "decline" ? "This invite was cancelled." : null;
    case "other":
      return `${NOT_DONE[action]} Check your connection and try again.`;
  }
}

export const declineQuestion = (name: string) =>
  `Decline ${name}’s invite? They can’t invite you to this album again, but you can invite them.`;

/** Says what leaving shows each person before they confirm. */
export function leaveQuestion(pairing: Pick<Pairing, "status" | "iFinished" | "friendFinished">, name: string): string {
  const what =
    pairing.status === "private" || (!pairing.iFinished && !pairing.friendFinished)
      ? "You’ll each need to score every track to see the other’s scores."
      : pairing.iFinished
        ? `You’ll see ${name}’s scores now. ${name} will see yours after scoring every track.`
        : `${name} will see your scores now. You’ll see ${name}’s after scoring every track.`;
  return `Stop rating this album with ${name}? You can’t start again. ${what}`;
}

/** A pairing's row in Updates: the words either side of the album's title, a second line, and where it goes. */
export function updateText(pairing: Pairing): { before: string; after: string; second: string | null; href: string } {
  const { status, invitedByMe, leftBy, hidden, iFinished, friendFinished, friendIsPrivate } = pairing;
  const { name } = pairing.friend;
  const album = `/album/${pairing.album.id}`;
  const compare = `${album}/compare/${pairing.friend.id}`;
  const row = (before: string, after: string, second: string | null, href = album) =>
    ({ before, after, second: friendIsPrivate ? "Private" : second, href: friendIsPrivate ? album : href });

  switch (status) {
    case "pending":
      return invitedByMe
        ? row(`You invited ${name} to rate`, "together", "Waiting for an answer")
        : row(`${name} invited you to rate`, "together", null);
    case "declined":
      return invitedByMe
        ? row(`${name} declined your invite to rate`, "together", null)
        : row(`You declined ${name}’s invite to rate`, "together", "You can still invite them");
    case "revealed":
      return row("Scores revealed for", "", `You and ${name} have both finished`, compare);
    case "left": {
      // Nobody left if the friendship ended: the row is here again because you're friends again.
      if (!leftBy) return row(`You and ${name} stopped rating`, "together", null, hidden ? album : compare);
      const second = hidden ? "Finish the album to see their scores" : "You can see their scores";
      return leftBy === "me"
        ? row("You stopped rating", `with ${name}`, second, hidden ? album : compare)
        : row(`${name} stopped rating`, "with you", second, hidden ? album : compare);
    }
    case "private":
      return row("You’re rating", `with ${name}`, null);
    case "scoring":
      if (friendFinished) return row(`${name} finished`, "", "Finish yours to see both sets of scores");
      if (iFinished) return row("You finished", "", `${name} is still scoring`);
      return invitedByMe
        ? row(`${name} accepted your invite to rate`, "together", "Scores stay hidden until you both finish")
        : row("You’re rating", `with ${name}`, "Scores stay hidden until you both finish");
  }
}
