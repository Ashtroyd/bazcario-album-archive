// Nothing here needs Spicetify, so the site's tests can run it.
export type ReplayValue = "Low" | "Medium" | "High" | "Very High";

/** What the server holds for one track or song. */
export type Values = { rating: number | null; replayValue: ReplayValue | null; notes: string };
/** What a save sends. A field that isn't here stays as it is on the server. */
export type Changes = Partial<Values>;
/** What was typed or picked and not saved yet. The score is kept as typed. */
export type Draft = { rating?: string; replayValue?: ReplayValue | null; notes?: string };

export type SaveOutcome<T> =
  | { kind: "saved"; values: Values; data: T }
  /** The score a note or replay value belonged to is gone. */
  | { kind: "cleared"; message: string }
  | { kind: "failed"; message: string };

export type EditorState<T> = {
  /** What the fields show. */
  rating: string;
  replayValue: ReplayValue | null;
  notes: string;
  /** The last answer from the server about this track. */
  data: T;
  status: "idle" | "saving" | "saved";
  message: string | null;
  /** A save didn't work, so there is something to try again. */
  retry: boolean;
  /** Goes up when the server says the score is gone, so the rest of the panel can catch up. */
  cleared: number;
};

export const SCORE_FIRST = "Add a score first. Your replay value and note will be saved with it.";
const BLANK: Values = { rating: null, replayValue: null, notes: "" };
const isEmpty = (value: object) => Object.keys(value).length === 0;

/** The score that was typed: null for an empty box, undefined if it isn't one from 0 to 10. */
function readScore(typed: string): number | null | undefined {
  if (!typed.trim()) return null;
  const score = Number(typed);
  return Number.isFinite(score) && score >= 0 && score <= 10 ? Math.round(score * 100) / 100 : undefined;
}

/** Without a score there is no replay value or note either. */
function apply(values: Values, changes: Changes): Values {
  const next = { ...values, ...changes };
  return next.rating === null ? BLANK : next;
}

/**
 * One track's score, replay value and note. What the server holds and what the person changed are
 * kept apart, so only real changes are sent and an old copy never goes back. There is one editor
 * per track, and what its `send` saves to is fixed when it's made: whatever plays later, an answer
 * only ever lands here. Saves go one at a time. It outlives the panel, so an edit that didn't save
 * is still there when the track comes back.
 */
export function createEditor<T>({ values, data, send, onUnseenFailure }: {
  values: Values;
  data: T;
  send: (changes: Changes) => Promise<SaveOutcome<T>>;
  /** A save failed with no panel open on this track. */
  onUnseenFailure?: (message: string) => void;
}) {
  let server = values;
  /** On its way. */
  let sending: Changes | null = null;
  /** Finished changes the server doesn't have yet: waiting their turn, or didn't save. */
  let owed: Changes = {};
  let draft: Draft = {};
  /** Goes up whenever a save starts or ends, so an answer read before then isn't used. */
  let version = 0;
  let cleared = 0;
  let status: EditorState<T>["status"] = "idle";
  let message: string | null = null;
  const listeners = new Set<() => void>();
  let state = read();

  /** What the server will hold once every finished change has saved. */
  function held() {
    return apply(apply(server, sending ?? {}), owed);
  }

  function read(): EditorState<T> {
    const base = held();
    return {
      rating: draft.rating ?? (base.rating === null ? "" : String(base.rating)),
      replayValue: draft.replayValue === undefined ? base.replayValue : draft.replayValue,
      notes: draft.notes ?? base.notes,
      data,
      status,
      message,
      retry: !sending && !isEmpty(owed),
      cleared,
    };
  }

  function publish() {
    state = read();
    listeners.forEach((listener) => listener());
  }

  /** Moves what really changed from the draft to what is owed. False when something has to be fixed first. */
  function finishDraft(): boolean {
    const base = held();
    const rating = draft.rating === undefined ? base.rating : readScore(draft.rating);
    if (rating === undefined) {
      message = "Use a score from 0 to 10.";
      return false;
    }
    if (rating === null) {
      if (base.rating !== null) {
        // Clearing takes all three, so a new score sent after a failed clear can't bring the old note back.
        owed = BLANK;
        draft = {};
        return true;
      }
      draft = { ...draft, rating: undefined };
      if (draft.replayValue || draft.notes?.trim()) {
        message = SCORE_FIRST;
        return false;
      }
      draft = {};
      return true;
    }
    if (rating !== base.rating) owed = { ...owed, rating };
    if (draft.replayValue !== undefined && draft.replayValue !== base.replayValue) owed = { ...owed, replayValue: draft.replayValue };
    const notes = draft.notes?.trim();
    if (notes !== undefined && notes !== base.notes) owed = { ...owed, notes };
    draft = {};
    return true;
  }

  async function pump() {
    if (sending || isEmpty(owed)) return;
    sending = owed;
    owed = {};
    version += 1;
    status = "saving";
    message = null;
    publish();
    const sent = sending;
    const outcome = await send(sent.rating === null ? { rating: null } : sent).catch(
      (): SaveOutcome<T> => ({ kind: "failed", message: "Album Archive could not complete that request." }),
    );
    /** Something was finished while this was on its way, so it goes next, whatever happened. */
    const next = !isEmpty(owed);
    sending = null;
    version += 1;
    status = "idle";
    if (outcome.kind === "saved") {
      server = outcome.values;
      data = outcome.data;
      status = "saved";
    } else {
      owed = { ...sent, ...owed };
      message = outcome.message;
      if (outcome.kind === "cleared") {
        server = BLANK;
        cleared += 1;
        // Only a new score gives a note or replay value something to belong to.
        if (owed.rating === undefined) owed = {};
      }
      if (!next && listeners.size === 0) onUnseenFailure?.(outcome.message);
    }
    if (next && !isEmpty(owed)) void pump();
    else publish();
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Something was typed or picked. Nothing is sent yet. */
    edit(change: Draft) {
      draft = { ...draft, ...change };
      publish();
    },
    /**
     * Sends what changed, with anything on this track that didn't save before. Nothing changed
     * sends nothing, even then: the server may hold something newer, so that waits for `retry`.
     */
    commit() {
      message = isEmpty(owed) ? null : message;
      const before = owed;
      if (finishDraft() && owed !== before) void pump();
      publish();
    },
    /** The person asked for what didn't save to be sent again. */
    retry() {
      if (finishDraft()) void pump();
      publish();
    },
    /**
     * The song changed or the panel closed. A score box left empty is more likely someone about to
     * type than a clear, and a score that isn't valid can't be sent, so neither goes.
     */
    leave() {
      if (draft.rating !== undefined && readScore(draft.rating) == null) draft = { ...draft, rating: undefined };
      if (Object.values(draft).some((value) => value !== undefined)) {
        const before = owed;
        if (finishDraft() && owed !== before) void pump();
      }
      publish();
    },
    version: () => version,
    /** Takes in what the server held, unless a save started or ended after `readAt` was noted. */
    refresh(values: Values, next: T, readAt: number) {
      if (sending || readAt !== version) return;
      server = values;
      data = next;
      if (server.rating === null && owed.rating === undefined && !isEmpty(owed)) {
        // The score was cleared elsewhere before these could be saved.
        draft = { ...owed, rating: undefined, ...draft };
        owed = {};
        message = SCORE_FIRST;
      }
      publish();
    },
    /** The "saved" mark has been up long enough. */
    settle() {
      if (status !== "saved") return;
      status = "idle";
      publish();
    },
  };
}

export type Editor<T> = ReturnType<typeof createEditor<T>>;
