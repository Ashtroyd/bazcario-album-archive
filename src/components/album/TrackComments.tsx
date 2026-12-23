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
    <div>
      <h3 className="mb-2 px-4 text-xs font-medium text-muted">Comments on this track</h3>
      <CommentsThread
        initialComments={comments}
        targetType="track"
        targetId={trackId}
        revalidate={revalidate}
        me={viewer}
        groupClassName="bg-ivory"
        placeholder={`Comment on “${trackName}”`}
      />
    </div>
  );
}
