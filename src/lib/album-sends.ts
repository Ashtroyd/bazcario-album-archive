import type { QueueStatus } from "./listening-queue";
import { ratingProgress } from "./scoreTier";

export const SEND_NOTE_MAX = 200;
export const SENDS_PER_DAY = 20;

/** A friend in the "Send to a Friend" sheet. `sent` stays true if they dismissed it. */
export type SendFriend = { id: string; name: string; avatar: string | null; sent: boolean };

/** Where the person looking has got to with an album someone sent them. */
export type SentAlbumState =
  | { kind: "none" }
  | { kind: "queued"; status: QueueStatus }
  | { kind: "scoring"; rated: number; total: number }
  | { kind: "rated" };

export type SentItem = {
  id: string;
  at: string;
  sender: { id: string; name: string | null; avatar: string | null };
  album: { id: string; title: string; artist: string; cover: string | null };
  /** Plain text. */
  note: string | null;
  unread: boolean;
  mine: SentAlbumState;
};

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

/** The note as it will be saved: null when blank, undefined when it can't be sent. */
export function cleanSendNote(note: unknown): string | null | undefined {
  if (note == null) return null;
  if (typeof note !== "string") return undefined;
  const text = note.replaceAll("\0", "").trim();
  if ([...text].length > SEND_NOTE_MAX) return undefined; // counted as Postgres does
  return text || null;
}

/** Why a send failed. The sheet loads its list again on `not_friends`. */
export type SendFailureReason = "not_friends" | "limit" | "other";

/** Plain words, and a reason for the page to act on, for the codes `send_album` raises. */
export function sendFailure(error: { code?: string; message?: string }): { error: string; reason: SendFailureReason } {
  switch (error.message) {
    case "signed_out":
      return { reason: "other", error: "Sign in again to send this album." };
    case "not_friends":
      return { reason: "not_friends", error: "Someone you picked is no longer a friend. Nothing was sent." };
    case "daily_limit":
      return { reason: "limit", error: `You can send ${SENDS_PER_DAY} a day, and each friend counts as one. Nothing was sent.` };
    case "note_too_long":
      return { reason: "other", error: `Keep the note to ${SEND_NOTE_MAX} characters.` };
    case "no_album":
      return { reason: "other", error: "This album is no longer in the archive." };
    default:
      return { reason: "other", error: "Nothing was sent. Try again." };
  }
}

/** The table or function isn't there yet: the migration hasn't been applied. */
export function isMissingFromDatabase(error: { code?: string } | null): boolean {
  return ["42P01", "42883", "PGRST200", "PGRST202", "PGRST205"].includes(error?.code ?? "");
}

type Person = { id: string; display_name: string | null; avatar_url: string | null };
export type FriendshipRow = { user_id: string; requester: Person | null; recipient: Person | null };

/** The other person in each friendship, A to Z. */
export function toSendFriends(rows: FriendshipRow[], me: string, sentTo: Set<string>): SendFriend[] {
  const friends = new Map<string, SendFriend>();
  for (const row of rows) {
    const person = row.user_id === me ? row.recipient : row.requester;
    if (person) friends.set(person.id, { id: person.id, name: person.display_name ?? "Someone", avatar: person.avatar_url, sent: sentTo.has(person.id) });
  }
  return [...friends.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export type SentRow = {
  id: string;
  note: string | null;
  created_at: string;
  sender: Person | null;
  album: {
    id: string;
    title: string;
    artist: string;
    cover_image_url: string | null;
    /** The viewer's own rows only. */
    queue: { status: QueueStatus }[] | null;
    tracks: { scores: { rating: number | string | null }[] | null }[] | null;
  } | null;
};

export function sentAlbumState(album: NonNullable<SentRow["album"]>): SentAlbumState {
  const tracks = album.tracks ?? [];
  const rated = tracks.filter((track) => track.scores?.some((score) => score.rating != null)).length;
  const { total, complete } = ratingProgress(rated, tracks.length);
  if (complete) return { kind: "rated" };
  if (rated > 0) return { kind: "scoring", rated, total };
  const status = album.queue?.[0]?.status;
  return status ? { kind: "queued", status } : { kind: "none" };
}

export function toSentItems(rows: SentRow[], seenTs: number): SentItem[] {
  return rows.flatMap((row) =>
    row.sender && row.album
      ? [{
          id: row.id,
          at: row.created_at,
          sender: { id: row.sender.id, name: row.sender.display_name, avatar: row.sender.avatar_url },
          album: { id: row.album.id, title: row.album.title, artist: row.album.artist, cover: row.album.cover_image_url },
          note: row.note,
          unread: new Date(row.created_at).getTime() > seenTs,
          mine: sentAlbumState(row.album),
        }]
      : [],
  );
}
