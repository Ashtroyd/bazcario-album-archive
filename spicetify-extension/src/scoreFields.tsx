import {
  ArchiveApiError,
  saveRating,
  saveSongRating,
  type ReadyTrack,
  type ReplayValue,
  type SongRatingResponse,
} from "./api";
import { createEditor, type Changes, type Editor, type SaveOutcome, type Values } from "./editor";
import type { ExtensionConfig } from "./storage";
import type { ChangeEvent, KeyboardEvent } from "react";

const REPLAY_VALUES: ReplayValue[] = ["Low", "Medium", "High", "Very High"];
const REPLAY_LABELS: Record<ReplayValue, string> = {
  Low: "Low",
  Medium: "Med",
  High: "High",
  "Very High": "V.High",
};

export function friendlyError(error: unknown): string {
  if (error instanceof ArchiveApiError) return error.message;
  if (error instanceof TypeError) return "Could not reach Album Archive. Check the site URL and your connection.";
  return "Album Archive could not complete that request.";
}

type Stored = { rating: number | null; replayValue: ReplayValue | null; notes: string | null } | null;
const toValues = (stored: Stored): Values => ({ rating: stored?.rating ?? null, replayValue: stored?.replayValue ?? null, notes: stored?.notes ?? "" });

/** Kept for as long as Spotify is open, so an edit that didn't save is there when its track comes back. */
const albumEditors = new Map<string, Editor<ReadyTrack>>();
const songEditors = new Map<string, Editor<SongRatingResponse>>();
/** Another connection may be another person, so it never sees these edits. */
const keyFor = (config: ExtensionConfig, spotifyTrackId: string) => `${config.siteUrl}|${config.token}|${spotifyTrackId}`;

async function outcome<T>(save: Promise<T>, read: (data: T) => Stored): Promise<SaveOutcome<T>> {
  try {
    const data = await save;
    return { kind: "saved", values: toValues(read(data)), data };
  } catch (caught) {
    return { kind: caught instanceof ArchiveApiError && caught.status === 409 ? "cleared" : "failed", message: friendlyError(caught) };
  }
}

async function saveTrack(config: ExtensionConfig, spotifyTrackId: string, changes: Changes): Promise<ReadyTrack> {
  const answer = await saveRating(config, { spotifyTrackId, ...changes });
  if (answer.status !== "ready") throw new ArchiveApiError("This track is no longer linked to Album Archive.", 404);
  return answer;
}

const sayUnsaved = (name: string) => () => Spicetify.showNotification(`${name} didn’t save. Play it again to try once more.`, true);

export const findAlbumEditor = (config: ExtensionConfig, spotifyTrackId: string) => albumEditors.get(keyFor(config, spotifyTrackId));
export const findSongEditor = (config: ExtensionConfig, spotifyTrackId: string) => songEditors.get(keyFor(config, spotifyTrackId));

/** Hands a fresh answer to the track's editor, making one the first time. `readAt` is its version when the answer was asked for. */
export function takeAlbumTrack(config: ExtensionConfig, spotifyTrackId: string, data: ReadyTrack, readAt: number): Editor<ReadyTrack> {
  const found = findAlbumEditor(config, spotifyTrackId);
  if (found) {
    found.refresh(toValues(data.track), data, readAt);
    return found;
  }
  const editor = createEditor<ReadyTrack>({
    values: toValues(data.track),
    data,
    send: (changes) => outcome(saveTrack(config, spotifyTrackId, changes), (answer) => answer.track),
    onUnseenFailure: sayUnsaved(data.track.name),
  });
  albumEditors.set(keyFor(config, spotifyTrackId), editor);
  return editor;
}

export function takeSong(config: ExtensionConfig, spotifyTrackId: string, name: string, data: SongRatingResponse, readAt: number): Editor<SongRatingResponse> {
  const read = (answer: SongRatingResponse) => (answer.status === "ready" ? answer.song : null);
  const found = findSongEditor(config, spotifyTrackId);
  if (found) {
    found.refresh(toValues(read(data)), data, readAt);
    return found;
  }
  const editor = createEditor<SongRatingResponse>({
    values: toValues(read(data)),
    data,
    send: (changes) => outcome(saveSongRating(config, { spotifyTrackId, ...changes }), read),
    onUnseenFailure: sayUnsaved(name),
  });
  songEditors.set(keyFor(config, spotifyTrackId), editor);
  return editor;
}

/** Follows a track's editor while its panel is up. `onCleared`: the score turned out to be gone. */
export function useEditor<T>(editor: Editor<T>, onCleared: () => void) {
  const { useEffect, useRef, useSyncExternalStore } = Spicetify.React;
  const state = useSyncExternalStore(editor.subscribe, editor.getState);
  const clearedRef = useRef(state.cleared);

  // The song changed or the panel closed: an unsent edit goes to the track it was typed on.
  useEffect(() => () => editor.leave(), [editor]);

  useEffect(() => {
    if (state.status !== "saved") return;
    const timer = window.setTimeout(editor.settle, 1300);
    return () => window.clearTimeout(timer);
  }, [editor, state.status]);

  useEffect(() => {
    if (state.cleared === clearedRef.current) return;
    clearedRef.current = state.cleared;
    onCleared();
  });

  return state;
}

/** The score, replay value and note, the same for an album track and a standalone song. */
export function ScoreFields<T>({ editor, id, name, notePlaceholder }: { editor: Editor<T>; id: string; name: string; notePlaceholder: string }) {
  const state = Spicetify.React.useSyncExternalStore(editor.subscribe, editor.getState);
  const score = Math.max(0, Math.min(10, Number(state.rating) || 0));

  function typeScore(event: ChangeEvent<HTMLInputElement>) {
    // The browser gives an empty value for something that isn't a number, which must not clear the score.
    if (!event.target.validity.badInput) editor.edit({ rating: event.target.value });
  }

  return (
    <>
      <div className="baa-score-row">
        <label className="baa-score-label" htmlFor={id}>Your score<br />out of ten</label>
        <input
          id={id}
          className="baa-score"
          type="number"
          min="0"
          max="10"
          step="0.01"
          value={state.rating}
          placeholder="—"
          onChange={typeScore}
          onBlur={editor.commit}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
      </div>
      <input
        className="baa-range"
        type="range"
        min="0"
        max="10"
        step="0.1"
        value={score}
        aria-label={name}
        onChange={typeScore}
        onPointerUp={editor.commit}
        onKeyUp={(event: KeyboardEvent<HTMLInputElement>) => {
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) editor.commit();
        }}
      />

      <div className="baa-section">
        <span className="baa-section-label">Would replay?</span>
        <div className="baa-replay">
          {REPLAY_VALUES.map((value) => (
            <button
              key={value}
              type="button"
              data-active={state.replayValue === value}
              aria-pressed={state.replayValue === value}
              onClick={() => {
                editor.edit({ replayValue: state.replayValue === value ? null : value });
                editor.commit();
              }}
            >
              {REPLAY_LABELS[value]}
            </button>
          ))}
        </div>
      </div>

      <label className="baa-section baa-section-label">
        Listening note
        <textarea
          className="baa-notes"
          value={state.notes}
          maxLength={1000}
          placeholder={notePlaceholder}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) => editor.edit({ notes: event.target.value })}
          onBlur={editor.commit}
        />
      </label>

      {state.message && <div className="baa-error" role="status">{state.message}</div>}
      {state.retry && (
        <div className="baa-actions">
          <button className="baa-button baa-button-secondary" type="button" onClick={editor.retry}>Try again</button>
        </div>
      )}
    </>
  );
}
