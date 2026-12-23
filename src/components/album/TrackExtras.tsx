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
        <div className="list-group bg-ivory">
          <label className="form-row">
            <span className="form-label">Replay Value</span>
            <select value={entry.replay ?? ""} onChange={(e) => onDetails({ replay: REPLAY_VALUES.find((v) => v === e.target.value) ?? null })} className="form-value">
              <option value="">None</option>
              {REPLAY_VALUES.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="form-row" data-text>
            <span className="form-label">Note</span>
            <input
              value={notes}
              onChange={(e) => onNotes(e.target.value)}
              onBlur={() => onDetails({ notes: notes.trim() })}
              placeholder="A lyric or a moment"
              autoComplete="off"
              className="form-value"
            />
          </label>
        </div>
      ) : null}
      <TrackComments key={track.id} trackId={track.id} trackName={track.name} comments={track.comments} viewer={viewer} revalidate={revalidate} />
    </div>
  );
}
