import {
  ArchiveApiError,
  saveRating,
  saveSongRating,
  type ReadyTrack,
  type ReplayValue,
  type SongRatingResponse,
} from "./api";
import { stepScore } from "../../src/lib/scoreDraft";
import { createEditor, type Changes, type Editor, type SaveOutcome, type Values } from "./editor";
import { IconMinus, IconPlus } from "./icons";
import type { ExtensionConfig } from "./storage";
import type { ChangeEvent, KeyboardEvent, PointerEvent } from "react";

const REPLAY_VALUES: ReplayValue[] = ["Low", "Medium", "High", "Very High"];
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
export function ScoreFields<T>({ editor, id, name }: { editor: Editor<T>; id: string; name: string }) {
  const state = Spicetify.React.useSyncExternalStore(editor.subscribe, editor.getState);
  const typed = state.rating.trim() ? Number(state.rating) : null;
  const score = typed === null || Number.isNaN(typed) ? null : Math.max(0, Math.min(10, typed));

  function typeScore(event: ChangeEvent<HTMLInputElement>) {
    // The browser gives an empty value for something that isn't a number, which must not clear the score.
    if (!event.target.validity.badInput) editor.edit({ rating: event.target.value });
  }
  function step(direction: 1 | -1) {
    if (score === (direction > 0 ? 10 : 0)) return;
    editor.edit({ rating: String(stepScore(score, direction)) });
    editor.commit();
  }

  return (
    <>
      <div className="baa-score-row">
        <button className="baa-step" type="button" aria-label="Lower by a tenth" aria-disabled={score === 0} onClick={() => step(-1)}><IconMinus /></button>
        <input
          id={id}
          className="baa-score"
          type="number"
          min="0"
          max="10"
          step="0.01"
          value={state.rating}
          placeholder="–"
          aria-label={`Score for ${name}, out of 10`}
          data-long={state.rating.length > 3 || undefined}
          onChange={typeScore}
          onBlur={editor.commit}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
        />
        <button className="baa-step" type="button" aria-label="Raise by a tenth" aria-disabled={score === 10} onClick={() => step(1)}><IconPlus /></button>
      </div>
      <p className="baa-status" role="status">{state.status === "saving" ? "Saving…" : state.status === "saved" ? "Saved" : ""}</p>
      <input
        className="baa-slider"
        type="range"
        min="0"
        max="10"
        step="0.1"
        value={score ?? 5}
        aria-label={`Score for ${name}`}
        aria-valuetext={score === null ? "Not scored" : `${score} out of 10`}
        style={{ "--baa-fill": `${(score ?? 0) * 10}%` }}
        onChange={typeScore}
        onPointerUp={(event: PointerEvent<HTMLInputElement>) => {
          // Pressing the thumb where it rests, at 5, scores a blank track but fires no change.
          if (!editor.getState().rating) editor.edit({ rating: event.currentTarget.value });
          editor.commit();
        }}
        onKeyUp={(event: KeyboardEvent<HTMLInputElement>) => {
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) editor.commit();
        }}
      />
      <div className="baa-ticks" aria-hidden="true"><span>0</span><span>5</span><span>10</span></div>

      {state.message && <p className="baa-error" role="alert">{state.message}</p>}
      {state.retry && (
        <div className="baa-buttons">
          <button className="baa-button baa-button-grey" type="button" onClick={editor.retry}>Try Again</button>
        </div>
      )}

      <div className="baa-group">
        <div className="baa-block">
          <span className="baa-row-label" id={`${id}-replay`}>Replay Value</span>
          <div className="baa-segments" role="group" aria-labelledby={`${id}-replay`}>
            {REPLAY_VALUES.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={state.replayValue === value}
                onClick={() => {
                  editor.edit({ replayValue: state.replayValue === value ? null : value });
                  editor.commit();
                }}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
        <label className="baa-block">
          <span className="baa-row-label">Note</span>
          <textarea
            className="baa-note"
            rows={2}
            value={state.notes}
            maxLength={1000}
            placeholder="Lyric or moment"
            onChange={(event: ChangeEvent<HTMLTextAreaElement>) => editor.edit({ notes: event.target.value })}
            onBlur={editor.commit}
          />
        </label>
      </div>
    </>
  );
}
