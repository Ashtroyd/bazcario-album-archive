import type { RatingRow, Side } from "@/components/compare/CompareParts";

export type VisibleFriend = {
  /** The friend's side of each track they have a row for; hidden tracks are left out. */
  sides: Map<string, Side>;
  /** Tracks the friend has scored and the viewer hasn't. */
  hiddenTrackIds: Set<string>;
  /** Album details, without the album score or favourites that would give a hidden score away. */
  rating: RatingRow | null;
  /** The album score is held back while any track score is. */
  overallHidden: boolean;
  /** Whether the friend has anything on this album, hidden or not. */
  hasData: boolean;
  viewerHasScored: boolean;
};

/** A friend's scores for a track stay hidden until the viewer has scored it. Zero is a score. */
export function visibleFriend(
  mine: ReadonlyMap<string, Side>,
  theirs: ReadonlyMap<string, Side>,
  theirRating: RatingRow | null,
): VisibleFriend {
  const scored = (id: string | null) => id != null && mine.get(id)?.rating != null;

  const sides = new Map<string, Side>();
  const hiddenTrackIds = new Set<string>();
  for (const [id, side] of theirs) {
    if (side?.rating != null && !scored(id)) hiddenTrackIds.add(id);
    else sides.set(id, side);
  }
  const overallHidden = hiddenTrackIds.size > 0;

  return {
    sides,
    hiddenTrackIds,
    rating: theirRating && {
      ...theirRating,
      overall_rating: overallHidden ? null : theirRating.overall_rating,
      favorite_track_id: scored(theirRating.favorite_track_id) ? theirRating.favorite_track_id : null,
      least_favorite_track_id: scored(theirRating.least_favorite_track_id) ? theirRating.least_favorite_track_id : null,
    },
    overallHidden,
    hasData: theirs.size > 0 || theirRating != null,
    viewerHasScored: [...mine.keys()].some(scored),
  };
}
