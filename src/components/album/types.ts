import type { CommentRow } from "@/components/CommentsThread";
import type { ReplayValue } from "@/lib/types";

/** What you have said about one track. */
export type TrackEntry = { rating: number | null; replay: ReplayValue | null; notes: string };

export type SheetTrack = {
  id: string;
  name: string;
  order: number;
  durationMs: number | null;
  mine: TrackEntry;
  /** Comments on this track, oldest first. */
  comments: CommentRow[];
};

export type SaveNotice =
  | { kind: "cleared"; trackName: string; undo: () => void }
  | { kind: "error"; trackName: string; message: string };

export type Toast = SaveNotice & { id: number };

/** The signed-in viewer, for posting comments. */
export type Viewer = { id: string; name: string | null; avatar: string | null };
