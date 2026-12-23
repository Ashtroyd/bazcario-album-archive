import { CommentsThread, type CommentRow } from "@/components/CommentsThread";
import type { Viewer } from "./types";

/** The comment thread for a single track. */
export function TrackComments({
  trackId,
  trackName,
  comments,
  viewer,
  revalidate,
}: {
  trackId: string;
  trackName: string;
  comments: CommentRow[];
  viewer: Viewer;
  revalidate: string;
}) {
  return (
    <div className="max-w-xl">
      <p className="label">Comments on this track</p>
      <CommentsThread
        initialComments={comments}
        targetType="track"
        targetId={trackId}
        revalidate={revalidate}
        me={viewer}
        placeholder={`Comment on “${trackName}”`}
      />
    </div>
  );
}
