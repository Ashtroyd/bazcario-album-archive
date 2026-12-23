import { REPLAY_VALUES } from "@/lib/types";
import { TrackComments } from "./TrackComments";
import type { SheetTrack, TrackEntry, Viewer } from "./types";

/** Replay value, a note and comments: tucked away, because most scores don't need them. */
export function TrackExtras({ track, entry, notes, onNotes, onDetails, viewer, revalidate }: {
  track: SheetTrack;
  entry: TrackEntry;
  /** The note as typed. The sheet holds it, so closing can save it. */
  notes: string;
  onNotes: (notes: string) => void;
  onDetails: (change: Partial<TrackEntry>) => void;
  viewer: Viewer;
  revalidate: string;
}) {
  return (
    <div className="mt-4 space-y-5">
      {entry.rating != null ? (
        <>
          <fieldset>
            <legend className="label">Would you replay it?</legend>
            <div className="segmented flex-wrap rounded-[1.375rem]!">
              {REPLAY_VALUES.map((value) => (
                <button key={value} type="button" aria-pressed={entry.replay === value} onClick={() => onDetails({ replay: entry.replay === value ? null : value })} className="min-w-fit! px-1!">
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="block">
            <span className="label">Listening note</span>
            <input
              value={notes}
              onChange={(e) => onNotes(e.target.value)}
              onBlur={() => onDetails({ notes: notes.trim() })}
              placeholder="A lyric, feeling or moment"
              autoComplete="off"
              className="input"
            />
          </label>
        </>
      ) : null}
      <TrackComments key={track.id} trackId={track.id} trackName={track.name} comments={track.comments} viewer={viewer} revalidate={revalidate} />
    </div>
  );
}
