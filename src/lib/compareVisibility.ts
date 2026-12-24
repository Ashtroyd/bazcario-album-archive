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

export type VisibleGroup = {
  /** Track scores per person, without the ones the viewer hasn't earned. */
  scores: Map<string, Map<string, number>>;
  /** Album scores in the order of `people`; null while any of that person's tracks is hidden. */
  overall: (number | null)[];
  /** Per friend, the tracks they have scored and the viewer hasn't. Friends with none are left out. */
  hidden: Map<string, Set<string>>;
};

/** The same rule for a group: each friend's score for a track waits until the viewer has scored it. */
export function visibleGroup(
  viewer: string,
  people: string[],
  scores: ReadonlyMap<string, ReadonlyMap<string, number>>,
  overall: ReadonlyMap<string, number>,
): VisibleGroup {
  const mine = scores.get(viewer);
  const visible: VisibleGroup["scores"] = new Map();
  const hidden: VisibleGroup["hidden"] = new Map();
  for (const person of people) {
    const shown = new Map<string, number>();
    const held = new Set<string>();
    for (const [track, score] of scores.get(person) ?? []) {
      if (person === viewer || mine?.has(track)) shown.set(track, score);
      else held.add(track);
    }
    visible.set(person, shown);
    if (held.size > 0) hidden.set(person, held);
  }
  return { scores: visible, overall: people.map((p) => (hidden.has(p) ? null : (overall.get(p) ?? null))), hidden };
}
