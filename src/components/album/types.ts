import type { CommentRow } from "@/components/CommentsThread";
import type { EarlierScore } from "@/lib/earlierScores";
import type { ReplayValue } from "@/lib/types";

/** What you have said about one track. */
export type TrackEntry = { rating: number | null; replay: ReplayValue | null; notes: string };

export type SheetTrack = {
  id: string;
  name: string;
  order: number;
  durationMs: number | null;
  mine: TrackEntry;
  /** Scores you gave it before the current one. */
  earlier: EarlierScore[];
  /** Comments on this track, oldest first. */
  comments: CommentRow[];
};

export type SaveNotice =
  | { kind: "cleared"; trackName: string; undo: () => void }
  /** Closing the scoring sheet saved a score that was picked but not saved. */
  | { kind: "saved"; trackName: string; score: string; undo: () => void }
  /**
   * The entered score stays on the page until `retry` or a later save gets it to the server.
   * Without `retry` there is nothing to send again, and the message only needs an OK.
   */
  | { kind: "error"; trackName: string; message: string; retry?: () => void };

export type Toast = SaveNotice & { id: number };

/** The signed-in viewer, for posting comments. */
export type Viewer = { id: string; name: string | null; avatar: string | null };
