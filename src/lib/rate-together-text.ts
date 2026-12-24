/** What Rate Together says. Names are the friend's. */
import { listNames } from "./albumStory";
import { hiddenText, INVITES_PER_DAY, type InviteState, type Pairing, type RateTogetherReason } from "./rate-together";

export const TERMS =
  "You won’t see each other’s scores, notes or comments on this album until you’ve both scored every track. If one of you leaves, you’ll each need to finish it to see the other’s.";
/** Added when either person has scored a track already. */
export const SEEN = "Scores you’ve already seen can’t be unseen.";

export type PairAction = "accept" | "decline" | "cancel" | "leave";

/** Read out once it has worked. */
export const PAIR_DONE: Record<PairAction, string> = {
  accept: "Invite accepted",
  decline: "Invite declined",
  cancel: "Invite cancelled",
  leave: "You left",
};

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
      // Cancelling fails like this when the friend has just accepted, right above "Rating with Jo".
      if (action === "cancel") return "This invite has already been answered.";
      return action === "accept" || action === "decline" ? "This invite has ended." : null;
    case "other":
      return `${NOT_DONE[action]} Check your connection and try again.`;
  }
}

export const declineQuestion = (name: string) =>
  `Decline ${name}’s invite? They can’t invite you to this album again, but you can invite them.`;

/** Says what leaving shows each person before they confirm. */
export function leaveQuestion(pairing: Pick<Pairing, "iFinished" | "friendFinished">, name: string): string {
  const what =
    !pairing.iFinished && !pairing.friendFinished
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
      return row(`${name} declined your invite to rate`, "together", null);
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

/** Which pairings get a row on the album page, in order: invites, active, waiting, ended. */
export function pairRows(pairings: Pairing[]): Pairing[] {
  const place = (p: Pairing) =>
    p.status === "pending" ? (p.invitedByMe ? 2 : 0)
      : p.status === "scoring" || p.status === "private" ? 1
        : p.status === "left" && p.hidden ? 3
          : null;
  return [0, 1, 2, 3].flatMap((at) => pairings.filter((p) => place(p) === at));
}

/** One of those rows. An incoming invite has no status: the terms go there. */
export function pairRow(pairing: Pairing): { line: string; status: string | null; actions: PairAction[] } {
  const { status, invitedByMe, iFinished, friendFinished } = pairing;
  const { name } = pairing.friend;
  if (status === "pending") {
    return invitedByMe
      ? { line: `Invited ${name}`, status: "Waiting for an answer", actions: ["cancel"] }
      : { line: `${name} invited you to rate this together`, status: null, actions: ["decline", "accept"] };
  }
  if (status === "left") return { line: name, status: hiddenText(pairing), actions: [] };
  // Nothing to gain by leaving while they're Private, and it may have ended already.
  if (status === "private") return { line: `Rating with ${name}`, status: "Private", actions: [] };
  return {
    line: `Rating with ${name}`,
    status: friendFinished ? `${name} has finished` : iFinished ? `You’ve finished. ${name} is still scoring.` : `${name} is still scoring`,
    actions: ["leave"],
  };
}

/** Under your score when you finish first. Who is still scoring waits for the server to have your last score. */
export function waitingText(pairings: Pairing[]): string | null {
  const active = pairings.filter((p) => p.status === "scoring");
  if (active.length === 0) return null;
  const names = active.filter((p) => p.iFinished && !p.friendFinished).map((p) => p.friend.name);
  if (names.length === 0) return "Scores stay hidden until you both finish.";
  return names.length > 1
    ? `${listNames(names)} are still scoring. You’ll see each other’s scores once you’ve both finished.`
    : `${names[0]} is still scoring. You’ll see each other’s scores when you’ve both finished.`;
}

/** Second line for a friend in the invite sheet who can't be chosen. */
export const INVITE_STATE: Record<Exclude<InviteState["kind"], "available">, string> = {
  invited: "Invited",
  invited_you: "Invited you",
  scoring: "Rating together",
  revealed: "Scores revealed",
  left: "Ended. It’s once per album with each friend.",
  declined: "Declined. They can still invite you.",
  private: "Private",
  both_finished: "You’ve both finished",
};

/** What Compare says in place of the scores, or null when there's nothing hidden. */
export function compareHidden(pairing: Pairing | undefined, name: string): { title: string; body: string; keepScoring: boolean } | null {
  if (!pairing || !hiddenText(pairing)) return null;
  if (pairing.friendIsPrivate) return { title: "Private", body: `${name}’s ratings are private.`, keepScoring: false };
  if (pairing.status === "left") return { title: "Hidden Until You Finish", body: `Score every track to see ${name}’s scores.`, keepScoring: true };
  return { title: "Hidden Until You Both Finish", body: pairing.friendFinished ? `${name} has finished.` : `${name} is still scoring.`, keepScoring: !pairing.iFinished };
}
