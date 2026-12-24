"use strict";
(() => {
  // spicetify-extension/src/api.ts
  var ArchiveApiError = class extends Error {
    constructor(message, status) {
      super(message);
      this.status = status;
    }
  };
  async function archiveRequest(config, path, init = {}) {
    const response = await fetch(`${config.siteUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
        ...init.headers
      }
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new ArchiveApiError(body.error ?? "Album Archive did not respond.", response.status);
    }
    return body;
  }
  function getCurrent(config, spotifyAlbumId, spotifyTrackId) {
    const params = new URLSearchParams({ spotifyAlbumId, spotifyTrackId });
    return archiveRequest(config, `/api/extension/current?${params}`);
  }
  function getAccount(config) {
    return archiveRequest(config, "/api/extension/account");
  }
  function importAlbum(config, spotifyAlbumId) {
    return archiveRequest(config, "/api/extension/import", {
      method: "POST",
      body: JSON.stringify({ spotifyAlbumId })
    });
  }
  function saveRating(config, input) {
    return archiveRequest(config, "/api/extension/rating", {
      method: "PUT",
      body: JSON.stringify(input)
    });
  }
  function getSongRating(config, spotifyTrackId) {
    const params = new URLSearchParams({ spotifyTrackId });
    return archiveRequest(config, `/api/extension/song-rating?${params}`);
  }
  function saveSongRating(config, input) {
    return archiveRequest(config, "/api/extension/song-rating", {
      method: "PUT",
      body: JSON.stringify(input)
    });
  }
  function saveSharing(config, share) {
    return archiveRequest(config, "/api/extension/sharing", {
      method: "PUT",
      body: JSON.stringify({ share })
    });
  }
  function reportPlaying(config, input) {
    return archiveRequest(config, "/api/extension/now-playing", {
      method: "PUT",
      body: JSON.stringify(input)
    });
  }
  function reportStopped(config) {
    return archiveRequest(config, "/api/extension/now-playing", { method: "DELETE" });
  }

  // spicetify-extension/src/player.ts
  function spotifyId(uri, kind) {
    if (typeof uri !== "string") return null;
    const match = uri.match(new RegExp(`^spotify:${kind}:([A-Za-z0-9]{22})$`));
    return match?.[1] ?? null;
  }
  function readPlayingTrack() {
    const item = Spicetify.Player.data?.item;
    if (!item || item.type !== "track" || item.metadata?.is_local === "true") return null;
    const spotifyTrackId = spotifyId(item.uri, "track");
    const spotifyAlbumId = spotifyId(item.metadata?.album_uri, "album");
    if (!spotifyTrackId || !spotifyAlbumId) return null;
    return {
      spotifyTrackId,
      spotifyAlbumId,
      trackName: item.name ?? item.metadata?.title ?? "Current track",
      albumName: item.album?.name ?? item.metadata?.album_title ?? "",
      artistName: item.artists?.map((artist) => artist.name).filter(Boolean).join(", ") ?? item.metadata?.artist_name ?? "",
      imageUrl: item.images?.[0]?.url ?? item.metadata?.image_xlarge_url ?? item.metadata?.image_large_url ?? null
    };
  }

  // spicetify-extension/src/reporting.ts
  var DRIFT_MS = 3e4;
  function nextReport(last2, moment, now) {
    if (!moment.trackId || !moment.playing) return last2 ? "stopped" : null;
    if (last2?.trackId !== moment.trackId) return "playing";
    return Math.abs(now + moment.remainingMs - last2.endsAt) > DRIFT_MS ? "playing" : null;
  }

  // spicetify-extension/src/storage.ts
  var STORAGE_KEY = "album-archive:connection";
  var DEFAULT_SITE_URL = "https://bazcario-album-archive.vercel.app";
  function loadConfig() {
    const raw = Spicetify.LocalStorage.get(STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed.siteUrl || !parsed.token) return null;
      return parsed;
    } catch {
      return null;
    }
  }
  function saveConfig(config) {
    Spicetify.LocalStorage.set(STORAGE_KEY, JSON.stringify(config));
  }
  function clearConfig() {
    Spicetify.LocalStorage.set(STORAGE_KEY, "");
  }

  // spicetify-extension/src/listening.ts
  var TICK_MS = 3e4;
  var SETTLE_MS = 8e3;
  var RECHECK_MS = 10 * 6e4;
  var sharing = null;
  var checkedAt = 0;
  var token = null;
  var rejected = false;
  var last = null;
  var settledAt = 0;
  var busy = false;
  var listeners = /* @__PURE__ */ new Set();
  var getSharing = () => sharing;
  function onSharingChange(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  function setSharing(next) {
    sharing = next;
    checkedAt = Date.now();
    listeners.forEach((listener) => listener());
  }
  function noteAccount(account) {
    setSharing(
      typeof account.shareListening === "boolean" ? { on: account.shareListening, activityHidden: account.activityHidden === true } : null
    );
  }
  async function changeSharing(config, share) {
    noteAccount(await saveSharing(config, share));
    last = null;
    void tick();
  }
  async function report(config) {
    if (checkedAt === 0 || !sharing?.on && Date.now() - checkedAt > RECHECK_MS) noteAccount(await getAccount(config));
    if (!sharing?.on || sharing.activityHidden) {
      last = null;
      return;
    }
    const track = readPlayingTrack();
    const remainingMs = Math.max(0, Spicetify.Player.getDuration() - Spicetify.Player.getProgress());
    const now = Date.now();
    const next = nextReport(
      last,
      { trackId: track?.spotifyTrackId ?? null, playing: Spicetify.Player.isPlaying(), remainingMs },
      now
    );
    if (next === "stopped") {
      await reportStopped(config);
      last = null;
    } else if (next === "playing" && track) {
      const result = await reportPlaying(config, { ...track, remainingMs });
      if (result.sharing) last = { trackId: track.spotifyTrackId, endsAt: now + remainingMs };
      else checkedAt = 0;
    }
  }
  async function tick() {
    const config = loadConfig();
    if (config?.token !== token) {
      token = config?.token ?? null;
      rejected = false;
      last = null;
      checkedAt = 0;
    }
    if (!config || busy || rejected || Date.now() < settledAt) return;
    busy = true;
    try {
      await report(config);
    } catch (caught) {
      if (caught instanceof ArchiveApiError && caught.status === 401) rejected = true;
    } finally {
      busy = false;
    }
  }
  function startSharing() {
    const settle = () => {
      settledAt = Date.now() + SETTLE_MS;
      window.setTimeout(() => void tick(), SETTLE_MS + 50);
    };
    Spicetify.Player.addEventListener("songchange", settle);
    Spicetify.Player.addEventListener("onplaypause", settle);
    window.setInterval(() => void tick(), TICK_MS);
    settle();
  }

  // spicetify-extension/src/editor.ts
  var SCORE_FIRST = "Add a score first. Your replay value and note will be saved with it.";
  var BLANK = { rating: null, replayValue: null, notes: "" };
  var isEmpty = (value) => Object.keys(value).length === 0;
  function readScore(typed) {
    if (!typed.trim()) return null;
    const score = Number(typed);
    return Number.isFinite(score) && score >= 0 && score <= 10 ? Math.round(score * 100) / 100 : void 0;
  }
  function apply(values, changes) {
    const next = { ...values, ...changes };
    return next.rating === null ? BLANK : next;
  }
  function createEditor({ values, data, send, onUnseenFailure }) {
    let server = values;
    let sending = null;
    let owed = {};
    let draft = {};
    let version = 0;
    let cleared = 0;
    let status = "idle";
    let message = null;
    const listeners2 = /* @__PURE__ */ new Set();
    let state = read();
    function held() {
      return apply(apply(server, sending ?? {}), owed);
    }
    function read() {
      const base = held();
      return {
        rating: draft.rating ?? (base.rating === null ? "" : String(base.rating)),
        replayValue: draft.replayValue === void 0 ? base.replayValue : draft.replayValue,
        notes: draft.notes ?? base.notes,
        data,
        status,
        message,
        retry: !sending && !isEmpty(owed),
        cleared
      };
    }
    function publish() {
      state = read();
      listeners2.forEach((listener) => listener());
    }
    function finishDraft() {
      const base = held();
      const rating = draft.rating === void 0 ? base.rating : readScore(draft.rating);
      if (rating === void 0) {
        message = "Use a score from 0 to 10.";
        return false;
      }
      if (rating === null) {
        if (base.rating !== null) {
          owed = BLANK;
          draft = {};
          return true;
        }
        draft = { ...draft, rating: void 0 };
        if (draft.replayValue || draft.notes?.trim()) {
          message = SCORE_FIRST;
          return false;
        }
        draft = {};
        return true;
      }
      if (rating !== base.rating) owed = { ...owed, rating };
      if (draft.replayValue !== void 0 && draft.replayValue !== base.replayValue) owed = { ...owed, replayValue: draft.replayValue };
      const notes = draft.notes?.trim();
      if (notes !== void 0 && notes !== base.notes) owed = { ...owed, notes };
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
      const outcome2 = await send(sent.rating === null ? { rating: null } : sent).catch(
        () => ({ kind: "failed", message: "Album Archive could not complete that request." })
      );
      const next = !isEmpty(owed);
      sending = null;
      version += 1;
      status = "idle";
      if (outcome2.kind === "saved") {
        server = outcome2.values;
        data = outcome2.data;
        status = "saved";
      } else {
        owed = { ...sent, ...owed };
        message = outcome2.message;
        if (outcome2.kind === "cleared") {
          server = BLANK;
          cleared += 1;
          if (owed.rating === void 0) owed = {};
        }
        if (!next && listeners2.size === 0) onUnseenFailure?.(outcome2.message);
      }
      if (next && !isEmpty(owed)) void pump();
      else publish();
    }
    return {
      getState: () => state,
      subscribe(listener) {
        listeners2.add(listener);
        return () => void listeners2.delete(listener);
      },
      /** Something was typed or picked. Nothing is sent yet. */
      edit(change) {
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
        if (draft.rating !== void 0 && readScore(draft.rating) == null) draft = { ...draft, rating: void 0 };
        if (Object.values(draft).some((value) => value !== void 0)) {
          const before = owed;
          if (finishDraft() && owed !== before) void pump();
        }
        publish();
      },
      version: () => version,
      /** Takes in what the server held, unless a save started or ended after `readAt` was noted. */
      refresh(values2, next, readAt) {
        if (sending || readAt !== version) return;
        server = values2;
        data = next;
        if (server.rating === null && owed.rating === void 0 && !isEmpty(owed)) {
          draft = { ...owed, rating: void 0, ...draft };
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
      }
    };
  }

  // spicetify-extension/src/scoreFields.tsx
  var REPLAY_VALUES = ["Low", "Medium", "High", "Very High"];
  var REPLAY_LABELS = {
    Low: "Low",
    Medium: "Med",
    High: "High",
    "Very High": "V.High"
  };
  function friendlyError(error) {
    if (error instanceof ArchiveApiError) return error.message;
    if (error instanceof TypeError) return "Could not reach Album Archive. Check the site URL and your connection.";
    return "Album Archive could not complete that request.";
  }
  var toValues = (stored) => ({ rating: stored?.rating ?? null, replayValue: stored?.replayValue ?? null, notes: stored?.notes ?? "" });
  var albumEditors = /* @__PURE__ */ new Map();
  var songEditors = /* @__PURE__ */ new Map();
  var keyFor = (config, spotifyTrackId) => `${config.siteUrl}|${config.token}|${spotifyTrackId}`;
  async function outcome(save, read) {
    try {
      const data = await save;
      return { kind: "saved", values: toValues(read(data)), data };
    } catch (caught) {
      return { kind: caught instanceof ArchiveApiError && caught.status === 409 ? "cleared" : "failed", message: friendlyError(caught) };
    }
  }
  async function saveTrack(config, spotifyTrackId, changes) {
    const answer = await saveRating(config, { spotifyTrackId, ...changes });
    if (answer.status !== "ready") throw new ArchiveApiError("This track is no longer linked to Album Archive.", 404);
    return answer;
  }
  var sayUnsaved = (name) => () => Spicetify.showNotification(`${name} didn\u2019t save. Play it again to try once more.`, true);
  var findAlbumEditor = (config, spotifyTrackId) => albumEditors.get(keyFor(config, spotifyTrackId));
  var findSongEditor = (config, spotifyTrackId) => songEditors.get(keyFor(config, spotifyTrackId));
  function takeAlbumTrack(config, spotifyTrackId, data, readAt) {
    const found = findAlbumEditor(config, spotifyTrackId);
    if (found) {
      found.refresh(toValues(data.track), data, readAt);
      return found;
    }
    const editor = createEditor({
      values: toValues(data.track),
      data,
      send: (changes) => outcome(saveTrack(config, spotifyTrackId, changes), (answer) => answer.track),
      onUnseenFailure: sayUnsaved(data.track.name)
    });
    albumEditors.set(keyFor(config, spotifyTrackId), editor);
    return editor;
  }
  function takeSong(config, spotifyTrackId, name, data, readAt) {
    const read = (answer) => answer.status === "ready" ? answer.song : null;
    const found = findSongEditor(config, spotifyTrackId);
    if (found) {
      found.refresh(toValues(read(data)), data, readAt);
      return found;
    }
    const editor = createEditor({
      values: toValues(read(data)),
      data,
      send: (changes) => outcome(saveSongRating(config, { spotifyTrackId, ...changes }), read),
      onUnseenFailure: sayUnsaved(name)
    });
    songEditors.set(keyFor(config, spotifyTrackId), editor);
    return editor;
  }
  function useEditor(editor, onCleared) {
    const { useEffect, useRef, useSyncExternalStore } = Spicetify.React;
    const state = useSyncExternalStore(editor.subscribe, editor.getState);
    const clearedRef = useRef(state.cleared);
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
  function ScoreFields({ editor, id, name, notePlaceholder }) {
    const state = Spicetify.React.useSyncExternalStore(editor.subscribe, editor.getState);
    const score = Math.max(0, Math.min(10, Number(state.rating) || 0));
    function typeScore(event) {
      if (!event.target.validity.badInput) editor.edit({ rating: event.target.value });
    }
    return /* @__PURE__ */ Spicetify.React.createElement(Spicetify.React.Fragment, null, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-score-row" }, /* @__PURE__ */ Spicetify.React.createElement("label", { className: "baa-score-label", htmlFor: id }, "Your score", /* @__PURE__ */ Spicetify.React.createElement("br", null), "out of ten"), /* @__PURE__ */ Spicetify.React.createElement(
      "input",
      {
        id,
        className: "baa-score",
        type: "number",
        min: "0",
        max: "10",
        step: "0.01",
        value: state.rating,
        placeholder: "\u2014",
        onChange: typeScore,
        onBlur: editor.commit,
        onKeyDown: (event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }
      }
    )), /* @__PURE__ */ Spicetify.React.createElement(
      "input",
      {
        className: "baa-range",
        type: "range",
        min: "0",
        max: "10",
        step: "0.1",
        value: score,
        "aria-label": name,
        onChange: typeScore,
        onPointerUp: editor.commit,
        onKeyUp: (event) => {
          if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End"].includes(event.key)) editor.commit();
        }
      }
    ), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-section" }, /* @__PURE__ */ Spicetify.React.createElement("span", { className: "baa-section-label" }, "Would replay?"), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-replay" }, REPLAY_VALUES.map((value) => /* @__PURE__ */ Spicetify.React.createElement(
      "button",
      {
        key: value,
        type: "button",
        "data-active": state.replayValue === value,
        "aria-pressed": state.replayValue === value,
        onClick: () => {
          editor.edit({ replayValue: state.replayValue === value ? null : value });
          editor.commit();
        }
      },
      REPLAY_LABELS[value]
    )))), /* @__PURE__ */ Spicetify.React.createElement("label", { className: "baa-section baa-section-label" }, "Listening note", /* @__PURE__ */ Spicetify.React.createElement(
      "textarea",
      {
        className: "baa-notes",
        value: state.notes,
        maxLength: 1e3,
        placeholder: notePlaceholder,
        onChange: (event) => editor.edit({ notes: event.target.value }),
        onBlur: editor.commit
      }
    )), state.message && /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-error", role: "status" }, state.message), state.retry && /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions" }, /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button baa-button-secondary", type: "button", onClick: editor.retry }, "Try again")));
  }

  // spicetify-extension/src/styles.ts
  var PANEL_STYLES = `
:root {
  --baa-drawer-width: min(380px, calc(100vw - 32px));
}

.baa-drawer {
  position: fixed;
  z-index: 10000;
  top: 64px;
  right: 8px;
  bottom: 98px;
  width: var(--baa-drawer-width);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  color: var(--spice-text, #fff);
  background: color-mix(in srgb, var(--spice-main, #121212) 96%, #000);
  border: 1px solid color-mix(in srgb, var(--spice-text, #fff) 12%, transparent);
  border-radius: 10px;
  box-shadow: 0 24px 70px rgba(0, 0, 0, .55);
}

.baa-drawer-header {
  min-height: 52px;
  padding: 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid color-mix(in srgb, var(--spice-text, #fff) 10%, transparent);
  font-size: 14px;
  font-weight: 700;
}

.baa-drawer-header button,
.baa-settings {
  border: 0;
  color: inherit;
  background: transparent;
  cursor: pointer;
}

.baa-drawer-header button {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  font-size: 24px;
  line-height: 1;
}

.baa-drawer-header button:hover { background: rgba(255, 255, 255, .08); }
.baa-drawer-scroll { min-height: 0; overflow: auto; }

.baa-panel {
  --baa-ink: #f5f3ee;
  --baa-muted: #aaa6a0;
  --baa-line: rgba(255,255,255,.11);
  --baa-surface: rgba(255,255,255,.065);
  --baa-accent: #e47a5b;
  --baa-accent-bright: #f29879;
  color: var(--baa-ink);
  min-height: 100%;
  padding: 18px 16px 28px;
  font-family: var(--encore-body-font-stack, CircularSp, system-ui, sans-serif);
}
.baa-mode {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 3px;
  margin-bottom: 18px;
  padding: 3px;
  border: 1px solid var(--baa-line);
  border-radius: 999px;
  background: rgba(255,255,255,.035);
}
.baa-mode button {
  border: 0;
  border-radius: 999px;
  padding: 7px 9px;
  color: var(--baa-muted);
  background: transparent;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
}
.baa-mode button[aria-selected="true"] {
  color: #171717;
  background: var(--baa-accent);
}
.baa-song-album {
  margin: -7px 0 15px;
  color: var(--baa-muted);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.baa-panel * { box-sizing: border-box; }
.baa-account {
  position: relative;
  display: grid;
  grid-template-columns: 32px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  padding: 9px 10px 9px 12px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--baa-accent) 28%, var(--baa-line));
  border-radius: 10px;
  background: linear-gradient(100deg, color-mix(in srgb, var(--baa-accent) 11%, transparent), rgba(255,255,255,.025) 60%);
}
.baa-account::before {
  position: absolute;
  inset: 0 auto 0 0;
  width: 2px;
  background: var(--baa-accent);
  content: "";
}
.baa-account-avatar {
  position: relative;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--baa-accent) 48%, transparent);
  border-radius: 50%;
  background: color-mix(in srgb, var(--baa-accent) 20%, #17110f);
  color: var(--baa-accent-bright);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .04em;
}
.baa-account-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.baa-account-copy { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.baa-account-copy span { color: var(--baa-muted); font-size: 8px; font-weight: 750; letter-spacing: .14em; text-transform: uppercase; }
.baa-account-copy strong { overflow: hidden; color: var(--baa-ink); font-size: 12px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.baa-account > button {
  border: 0;
  border-radius: 999px;
  padding: 6px 8px;
  background: rgba(255,255,255,.06);
  color: var(--baa-muted);
  font: inherit;
  font-size: 9px;
  font-weight: 700;
  cursor: pointer;
}
.baa-account > button:hover { background: rgba(255,255,255,.11); color: var(--baa-ink); }
.baa-share { margin: -4px 0 14px; }
.baa-share label { display: flex; align-items: flex-start; gap: 10px; padding: 6px 12px; cursor: pointer; }
.baa-share input { width: 16px; height: 16px; margin: 1px 0 0; flex: none; accent-color: var(--baa-accent); cursor: inherit; }
.baa-share span { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.baa-share strong { color: var(--baa-ink); font-size: 12px; font-weight: 650; }
.baa-share small { color: var(--baa-muted); font-size: 11px; line-height: 1.4; }
.baa-kicker { color: var(--baa-muted); font-size: 10px; font-weight: 700; letter-spacing: .15em; text-transform: uppercase; }
.baa-title { margin: 4px 0 0; font: 600 23px/1.08 Iowan Old Style, Georgia, serif; letter-spacing: -.02em; }
.baa-subtitle { margin: 5px 0 0; color: var(--baa-muted); font-size: 12px; line-height: 1.35; }
.baa-cover { display: block; width: 100%; aspect-ratio: 1; margin: 16px 0; border-radius: 5px; object-fit: cover; box-shadow: 0 14px 36px rgba(0,0,0,.35); }
.baa-trackline { display: flex; align-items: baseline; gap: 8px; padding-bottom: 13px; border-bottom: 1px solid var(--baa-line); }
.baa-track-number { color: var(--baa-muted); font: 600 11px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
.baa-track-name { min-width: 0; overflow: hidden; font-size: 14px; font-weight: 650; text-overflow: ellipsis; white-space: nowrap; }
.baa-score-row { display: grid; grid-template-columns: 1fr 88px; align-items: end; gap: 14px; margin: 20px 0 10px; }
.baa-score-label { align-self: center; color: var(--baa-muted); font-size: 11px; line-height: 1.4; text-transform: uppercase; letter-spacing: .1em; }
.baa-score { width: 100%; border: 0; border-bottom: 1px solid var(--baa-line); border-radius: 0; outline: 0; background: transparent; color: var(--baa-accent-bright); font: 750 50px/.9 ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: -.08em; text-align: right; }
.baa-score:focus { border-color: var(--baa-accent); }
.baa-range { width: 100%; accent-color: var(--baa-accent); cursor: pointer; }
.baa-section { margin-top: 20px; }
.baa-section-label { display: block; margin-bottom: 8px; color: var(--baa-muted); font-size: 10px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }
.baa-replay { display: grid; grid-template-columns: repeat(4, 1fr); overflow: hidden; border: 1px solid var(--baa-line); border-radius: 8px; }
.baa-replay button { min-width: 0; border: 0; border-right: 1px solid var(--baa-line); padding: 8px 2px; background: transparent; color: var(--baa-muted); font: inherit; font-size: 10px; cursor: pointer; }
.baa-replay button:last-child { border-right: 0; }
.baa-replay button[data-active="true"] { background: var(--baa-accent); color: #1b100d; font-weight: 750; }
.baa-notes, .baa-config-input { width: 100%; border: 1px solid var(--baa-line); border-radius: 8px; outline: none; background: var(--baa-surface); color: var(--baa-ink); font: inherit; font-size: 12px; }
.baa-notes { min-height: 72px; padding: 10px; resize: vertical; }
.baa-config-input { margin-top: 5px; padding: 9px 10px; }
.baa-notes:focus, .baa-config-input:focus { border-color: var(--baa-accent); }
.baa-actions { display: flex; align-items: center; gap: 8px; margin-top: 16px; }
.baa-button { border: 0; border-radius: 999px; padding: 9px 14px; background: var(--baa-accent); color: #1b100d; font: inherit; font-size: 12px; font-weight: 750; cursor: pointer; }
.baa-button:hover { background: var(--baa-accent-bright); }
.baa-button:disabled { cursor: wait; opacity: .55; }
.baa-button-secondary { background: var(--baa-surface); color: var(--baa-ink); }
.baa-button-secondary:hover { background: rgba(255,255,255,.12); }
.baa-status { margin-left: auto; color: var(--baa-muted); font-size: 10px; }
.baa-overall { display: flex; justify-content: space-between; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--baa-line); color: var(--baa-muted); font-size: 11px; }
.baa-overall strong { color: var(--baa-ink); font: 700 14px/1 ui-monospace, SFMono-Regular, Menlo, monospace; }
.baa-empty { display: grid; min-height: 340px; place-content: center; text-align: center; }
.baa-empty-mark { margin: 0 auto 14px; color: var(--baa-accent); font: 700 48px/1 Iowan Old Style, Georgia, serif; }
.baa-empty p { max-width: 240px; margin: 7px auto 0; color: var(--baa-muted); font-size: 12px; line-height: 1.5; }
.baa-error { margin-top: 12px; border-left: 2px solid var(--baa-accent); padding-left: 10px; color: #f0b3a0; font-size: 11px; line-height: 1.45; }
.baa-link { color: var(--baa-muted); font-size: 11px; text-decoration: none; }
.baa-link:hover { color: var(--baa-ink); text-decoration: underline; }
.baa-settings { margin-left: auto; border: 0; padding: 2px; background: transparent; color: var(--baa-muted); cursor: pointer; }
@media (prefers-reduced-motion: no-preference) {
  .baa-account { animation: baa-account-in .32s cubic-bezier(.2,.75,.25,1) both; }
  .baa-account > button, .baa-score, .baa-button, .baa-replay button { transition: border-color .15s, background-color .15s, color .15s; }
  @keyframes baa-account-in {
    from { opacity: 0; transform: translateY(-5px); }
    to { opacity: 1; transform: translateY(0); }
  }
}
`;

  // spicetify-extension/src/app.tsx
  var React;
  var refreshPanel = null;
  function ConnectionForm({ onConnect }) {
    const [siteUrl, setSiteUrl] = React.useState(DEFAULT_SITE_URL);
    const [token2, setToken] = React.useState("");
    const [error, setError] = React.useState(null);
    const [connecting, setConnecting] = React.useState(false);
    async function submit(event) {
      event.preventDefault();
      try {
        const normalizedUrl = new URL(siteUrl.trim());
        const local = normalizedUrl.hostname === "127.0.0.1" || normalizedUrl.hostname === "localhost";
        if (normalizedUrl.protocol !== "https:" && !(local && normalizedUrl.protocol === "http:")) {
          throw new Error("invalid URL");
        }
        if (!token2.trim().startsWith("baa_ext_")) throw new Error("invalid token");
        setConnecting(true);
        setError(null);
        await onConnect({ siteUrl: normalizedUrl.origin, token: token2.trim() });
      } catch (caught) {
        if (caught instanceof ArchiveApiError || caught instanceof TypeError) {
          setError(friendlyError(caught));
        } else {
          setError("Enter the Album Archive URL and a connection token from your profile.");
        }
      } finally {
        setConnecting(false);
      }
    }
    return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty" }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty-mark" }, "A"), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-kicker" }, "One-time setup"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, "Connect your archive"), /* @__PURE__ */ Spicetify.React.createElement("p", null, "Create a Spotify extension token from your Album Archive profile, then paste it here.")), /* @__PURE__ */ Spicetify.React.createElement("form", { onSubmit: submit }, /* @__PURE__ */ Spicetify.React.createElement("label", { className: "baa-section-label" }, "Album Archive URL", /* @__PURE__ */ Spicetify.React.createElement(
      "input",
      {
        className: "baa-config-input",
        value: siteUrl,
        onChange: (event) => setSiteUrl(event.target.value),
        inputMode: "url"
      }
    )), /* @__PURE__ */ Spicetify.React.createElement("label", { className: "baa-section-label baa-section" }, "Connection token", /* @__PURE__ */ Spicetify.React.createElement(
      "input",
      {
        className: "baa-config-input",
        type: "password",
        value: token2,
        onChange: (event) => setToken(event.target.value),
        placeholder: "baa_ext_\u2026",
        autoComplete: "off"
      }
    )), error && /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-error" }, error), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions" }, /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button", type: "submit", disabled: connecting }, connecting ? "Checking\u2026" : "Connect"), /* @__PURE__ */ Spicetify.React.createElement("a", { className: "baa-link", href: `${siteUrl.replace(/\/$/, "")}/profile`, target: "_blank", rel: "noreferrer" }, "Open profile"))));
  }
  function accountInitials(name) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "A";
    return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
  }
  function ShareSwitch() {
    const [sharing2, setSharing2] = React.useState(getSharing);
    const [saving, setSaving] = React.useState(false);
    const [error, setError] = React.useState(null);
    React.useEffect(() => onSharingChange(() => setSharing2(getSharing())), []);
    if (!sharing2) return null;
    async function toggle(event) {
      const config = loadConfig();
      if (!config) return;
      const share = event.target.checked;
      setSaving(true);
      setError(null);
      try {
        await changeSharing(config, share);
      } catch (caught) {
        setError(friendlyError(caught));
      } finally {
        setSaving(false);
      }
    }
    return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-share" }, /* @__PURE__ */ Spicetify.React.createElement("label", null, /* @__PURE__ */ Spicetify.React.createElement("input", { type: "checkbox", role: "switch", checked: sharing2.on, disabled: saving, onChange: toggle }), /* @__PURE__ */ Spicetify.React.createElement("span", null, /* @__PURE__ */ Spicetify.React.createElement("strong", null, "Share what I\u2019m playing"), /* @__PURE__ */ Spicetify.React.createElement("small", null, sharing2.on && sharing2.activityHidden ? "Paused: \u201CHide my activity\u201D is on in your profile." : "Friends see your current or last track on Album Archive."))), error && /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-error" }, error));
  }
  function AccountCue({
    account,
    onChange
  }) {
    return /* @__PURE__ */ Spicetify.React.createElement(Spicetify.React.Fragment, null, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-account", "aria-label": `Ratings save to ${account.displayName}` }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-account-avatar", "aria-hidden": "true" }, /* @__PURE__ */ Spicetify.React.createElement("span", null, accountInitials(account.displayName)), account.avatarUrl && /* @__PURE__ */ Spicetify.React.createElement("img", { src: account.avatarUrl, alt: "" })), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-account-copy" }, /* @__PURE__ */ Spicetify.React.createElement("span", null, "Saving to"), /* @__PURE__ */ Spicetify.React.createElement("strong", { title: account.displayName }, account.displayName)), /* @__PURE__ */ Spicetify.React.createElement("button", { type: "button", onClick: onChange, "aria-label": `Change from ${account.displayName}` }, "Change")), /* @__PURE__ */ Spicetify.React.createElement(ShareSwitch, null));
  }
  function EmptyState({
    title,
    body,
    account,
    onChangeAccount
  }) {
    return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, account && onChangeAccount && /* @__PURE__ */ Spicetify.React.createElement(AccountCue, { account, onChange: onChangeAccount }), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty" }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty-mark" }, "\u266A"), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-kicker" }, "Album Archive"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, title), /* @__PURE__ */ Spicetify.React.createElement("p", null, body)));
  }
  function ModeSwitch({
    mode,
    onChange
  }) {
    return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-mode", role: "tablist", "aria-label": "Rating type" }, /* @__PURE__ */ Spicetify.React.createElement("button", { type: "button", role: "tab", "aria-selected": mode === "song", onClick: () => onChange("song") }, "Song"), /* @__PURE__ */ Spicetify.React.createElement("button", { type: "button", role: "tab", "aria-selected": mode === "album", onClick: () => onChange("album") }, "Album track"));
  }
  function RatingPanel({
    editor,
    playing,
    onCleared,
    onDisconnect,
    account,
    mode,
    onModeChange
  }) {
    const { data, status } = useEditor(editor, onCleared);
    return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, /* @__PURE__ */ Spicetify.React.createElement(AccountCue, { account, onChange: onDisconnect }), /* @__PURE__ */ Spicetify.React.createElement(ModeSwitch, { mode, onChange: onModeChange }), /* @__PURE__ */ Spicetify.React.createElement("div", { style: { display: "flex", alignItems: "start", gap: "8px" } }, /* @__PURE__ */ Spicetify.React.createElement("div", { style: { minWidth: 0, flex: 1 } }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-kicker" }, "Now rating"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, data.album.title), /* @__PURE__ */ Spicetify.React.createElement("p", { className: "baa-subtitle" }, data.album.artist))), playing.imageUrl && /* @__PURE__ */ Spicetify.React.createElement("img", { className: "baa-cover", src: playing.imageUrl, alt: "" }), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-trackline" }, /* @__PURE__ */ Spicetify.React.createElement("span", { className: "baa-track-number" }, String(data.track.order).padStart(2, "0")), /* @__PURE__ */ Spicetify.React.createElement("span", { className: "baa-track-name", title: data.track.name }, data.track.name)), /* @__PURE__ */ Spicetify.React.createElement(ScoreFields, { editor, id: "baa-score", name: `Rating for ${data.track.name}`, notePlaceholder: "What stands out?" }), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-overall" }, /* @__PURE__ */ Spicetify.React.createElement("span", null, "Album average"), /* @__PURE__ */ Spicetify.React.createElement("strong", null, data.album.overallRating == null ? "\u2014" : data.album.overallRating.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""))), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions" }, /* @__PURE__ */ Spicetify.React.createElement("a", { className: "baa-link", href: data.album.archiveUrl, target: "_blank", rel: "noreferrer" }, "Open full album"), /* @__PURE__ */ Spicetify.React.createElement("span", { className: "baa-status" }, status === "saving" ? "Saving\u2026" : status === "saved" ? "\u2713 Saved" : "")));
  }
  function SingleSongPanel({
    editor,
    playing,
    config,
    onCleared,
    onDisconnect,
    account,
    mode,
    onModeChange
  }) {
    const { data, status } = useEditor(editor, onCleared);
    const saved = data.status === "ready" ? data.song : null;
    return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, /* @__PURE__ */ Spicetify.React.createElement(AccountCue, { account, onChange: onDisconnect }), /* @__PURE__ */ Spicetify.React.createElement(ModeSwitch, { mode, onChange: onModeChange }), /* @__PURE__ */ Spicetify.React.createElement("div", { style: { display: "flex", alignItems: "start", gap: "8px" } }, /* @__PURE__ */ Spicetify.React.createElement("div", { style: { minWidth: 0, flex: 1 } }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-kicker" }, "Standalone song"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, saved?.title ?? playing.trackName), /* @__PURE__ */ Spicetify.React.createElement("p", { className: "baa-subtitle" }, saved?.artist ?? playing.artistName))), playing.imageUrl && /* @__PURE__ */ Spicetify.React.createElement("img", { className: "baa-cover", src: playing.imageUrl, alt: "" }), /* @__PURE__ */ Spicetify.React.createElement("p", { className: "baa-song-album" }, saved?.albumTitle ?? playing.albumName), /* @__PURE__ */ Spicetify.React.createElement(ScoreFields, { editor, id: "baa-song-score", name: `Standalone rating for ${playing.trackName}`, notePlaceholder: "What makes this song stick?" }), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions" }, /* @__PURE__ */ Spicetify.React.createElement("a", { className: "baa-link", href: `${config.siteUrl}/songs`, target: "_blank", rel: "noreferrer" }, "Open song library"), /* @__PURE__ */ Spicetify.React.createElement("span", { className: "baa-status" }, status === "saving" ? "Saving\u2026" : status === "saved" ? "\u2713 Saved" : "")));
  }
  function ArchivePanel() {
    const [config, setConfig] = React.useState(() => loadConfig());
    const [account, setAccount] = React.useState(null);
    const [showSettings, setShowSettings] = React.useState(false);
    const [playing, setPlaying] = React.useState(() => readPlayingTrack());
    const [answer, setAnswer] = React.useState(null);
    const [mode, setMode] = React.useState("album");
    const [loading, setLoading] = React.useState(false);
    const [importing, setImporting] = React.useState(false);
    const [error, setError] = React.useState(null);
    const [accountError, setAccountError] = React.useState(null);
    const [accountAttempt, setAccountAttempt] = React.useState(0);
    const requestVersionRef = React.useRef(0);
    const loaded = playing && answer?.spotifyTrackId === playing.spotifyTrackId && answer.config === config ? answer : null;
    async function load(track, activeConfig, again = false) {
      const { spotifyTrackId } = track;
      requestVersionRef.current += 1;
      const version = requestVersionRef.current;
      const readAt = {
        track: findAlbumEditor(activeConfig, spotifyTrackId)?.version() ?? 0,
        song: findSongEditor(activeConfig, spotifyTrackId)?.version() ?? 0
      };
      setLoading(true);
      if (!again) setError(null);
      try {
        const [albumResult, songResult] = await Promise.all([
          getCurrent(activeConfig, track.spotifyAlbumId, spotifyTrackId),
          getSongRating(activeConfig, spotifyTrackId)
        ]);
        if (version === requestVersionRef.current) {
          setAnswer({
            spotifyTrackId,
            config: activeConfig,
            track: albumResult.status === "ready" ? takeAlbumTrack(activeConfig, spotifyTrackId, albumResult, readAt.track) : null,
            song: takeSong(activeConfig, spotifyTrackId, track.trackName, songResult, readAt.song)
          });
          setError(null);
        }
      } catch (caught) {
        if (version === requestVersionRef.current && !again) setError(friendlyError(caught));
      } finally {
        if (version === requestVersionRef.current) setLoading(false);
      }
    }
    const refresh = () => {
      if (loaded && playing && config && !loading) void load(playing, config, true);
    };
    React.useEffect(() => {
      refreshPanel = refresh;
      window.addEventListener("focus", refresh);
      return () => {
        if (refreshPanel === refresh) refreshPanel = null;
        window.removeEventListener("focus", refresh);
      };
    });
    React.useEffect(() => {
      const listener = () => setPlaying(readPlayingTrack());
      Spicetify.Player.addEventListener("songchange", listener);
      listener();
      return () => Spicetify.Player.removeEventListener("songchange", listener);
    }, []);
    React.useEffect(() => {
      if (!config || account) return;
      let active = true;
      void getAccount(config).then((next) => {
        if (active) {
          noteAccount(next);
          setAccount(next);
          setAccountError(null);
        }
      }).catch((caught) => {
        if (active) setAccountError(friendlyError(caught));
      });
      return () => {
        active = false;
      };
    }, [config, account, accountAttempt]);
    React.useEffect(() => {
      if (playing && config) void load(playing, config);
      return () => {
        requestVersionRef.current += 1;
      };
    }, [playing, config]);
    async function connect(next) {
      const nextAccount = await getAccount(next);
      saveConfig(next);
      noteAccount(nextAccount);
      setAccount(nextAccount);
      setAccountError(null);
      setAccountAttempt(0);
      setConfig(next);
      setShowSettings(false);
    }
    function disconnect() {
      clearConfig();
      setConfig(null);
      setAccount(null);
      setAccountError(null);
      setAnswer(null);
      setShowSettings(true);
    }
    async function addAlbum() {
      if (!playing || !config) return;
      setImporting(true);
      setError(null);
      try {
        await importAlbum(config, playing.spotifyAlbumId);
        await load(playing, config);
        Spicetify.showNotification("Added to Album Archive");
      } catch (caught) {
        setError(friendlyError(caught));
      } finally {
        setImporting(false);
      }
    }
    if (!config || showSettings) return /* @__PURE__ */ Spicetify.React.createElement(ConnectionForm, { onConnect: connect });
    if (accountError && !account) {
      return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty" }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty-mark" }, "!"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, "Account check failed"), /* @__PURE__ */ Spicetify.React.createElement("p", null, accountError), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions", style: { justifyContent: "center" } }, /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button", type: "button", onClick: () => {
        setAccountError(null);
        setAccountAttempt((value) => value + 1);
      } }, "Try again"), /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button baa-button-secondary", type: "button", onClick: disconnect }, "Reconnect"))));
    }
    if (!playing) return /* @__PURE__ */ Spicetify.React.createElement(EmptyState, { title: "Play an album", body: "The current track will appear here when Spotify starts playing an album.", account, onChangeAccount: () => setShowSettings(true) });
    if (loading && !loaded) return /* @__PURE__ */ Spicetify.React.createElement(EmptyState, { title: "Finding this track", body: `${playing.trackName} \xB7 ${playing.artistName}`, account, onChangeAccount: () => setShowSettings(true) });
    if (error && !loaded) {
      return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, account && /* @__PURE__ */ Spicetify.React.createElement(AccountCue, { account, onChange: () => setShowSettings(true) }), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty" }, /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-empty-mark" }, "!"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, "Connection interrupted"), /* @__PURE__ */ Spicetify.React.createElement("p", null, error), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions", style: { justifyContent: "center" } }, /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button", type: "button", onClick: () => void load(playing, config) }, "Try again"), /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button baa-button-secondary", type: "button", onClick: disconnect }, "Reconnect"))));
    }
    if (mode === "song" && loaded) {
      if (!account) return /* @__PURE__ */ Spicetify.React.createElement(EmptyState, { title: "Confirming your account", body: "Checking where your ratings will be saved\u2026" });
      return /* @__PURE__ */ Spicetify.React.createElement(
        SingleSongPanel,
        {
          key: `song ${playing.spotifyTrackId}`,
          editor: loaded.song,
          playing,
          config,
          onCleared: refresh,
          onDisconnect: () => setShowSettings(true),
          account,
          mode,
          onModeChange: setMode
        }
      );
    }
    if (loaded && !loaded.track) {
      if (!account) return /* @__PURE__ */ Spicetify.React.createElement(EmptyState, { title: "Confirming your account", body: "Checking where your ratings will be saved\u2026" });
      return /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-panel" }, /* @__PURE__ */ Spicetify.React.createElement(AccountCue, { account, onChange: () => setShowSettings(true) }), /* @__PURE__ */ Spicetify.React.createElement(ModeSwitch, { mode, onChange: setMode }), playing.imageUrl && /* @__PURE__ */ Spicetify.React.createElement("img", { className: "baa-cover", src: playing.imageUrl, alt: "" }), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-kicker" }, "Not linked yet"), /* @__PURE__ */ Spicetify.React.createElement("h2", { className: "baa-title" }, playing.albumName), /* @__PURE__ */ Spicetify.React.createElement("p", { className: "baa-subtitle" }, playing.artistName), /* @__PURE__ */ Spicetify.React.createElement("p", { style: { marginTop: "16px", color: "var(--baa-muted)", fontSize: "12px", lineHeight: 1.5 } }, "Add this Spotify edition to rate its tracks in Album Archive. An exact existing album will be linked automatically."), error && /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-error" }, error), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-actions" }, /* @__PURE__ */ Spicetify.React.createElement("button", { className: "baa-button", type: "button", disabled: importing, onClick: () => void addAlbum() }, importing ? "Adding\u2026" : "Add to Archive")));
    }
    if (loaded?.track) {
      if (!account) return /* @__PURE__ */ Spicetify.React.createElement(EmptyState, { title: "Confirming your account", body: "Checking where your ratings will be saved\u2026" });
      return /* @__PURE__ */ Spicetify.React.createElement(
        RatingPanel,
        {
          key: `track ${playing.spotifyTrackId}`,
          editor: loaded.track,
          playing,
          onCleared: refresh,
          onDisconnect: () => setShowSettings(true),
          account,
          mode,
          onModeChange: setMode
        }
      );
    }
    return /* @__PURE__ */ Spicetify.React.createElement(EmptyState, { title: "Opening your archive", body: "Loading the current track\u2026" });
  }
  function addStyles() {
    if (document.getElementById("album-archive-extension-styles")) return;
    const style = document.createElement("style");
    style.id = "album-archive-extension-styles";
    style.textContent = PANEL_STYLES;
    document.head.appendChild(style);
  }
  function Drawer({ onClose }) {
    return /* @__PURE__ */ Spicetify.React.createElement("aside", { className: "baa-drawer", "aria-label": "Album Archive" }, /* @__PURE__ */ Spicetify.React.createElement("header", { className: "baa-drawer-header" }, /* @__PURE__ */ Spicetify.React.createElement("span", null, "Album Archive"), /* @__PURE__ */ Spicetify.React.createElement("button", { type: "button", onClick: onClose, "aria-label": "Close Album Archive" }, "\xD7")), /* @__PURE__ */ Spicetify.React.createElement("div", { className: "baa-drawer-scroll" }, /* @__PURE__ */ Spicetify.React.createElement(ArchivePanel, null)));
  }
  (async function initializeAlbumArchive() {
    while (!Spicetify?.Player || !Spicetify?.React || !Spicetify?.ReactDOM || !Spicetify?.Topbar?.Button) {
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }
    React = Spicetify.React;
    addStyles();
    startSharing();
    const icon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.2"/><path d="M12 4v3M20 12h-3"/></svg>';
    if (Spicetify.Panel?.registerPanel) {
      const panel = Spicetify.Panel.registerPanel({
        label: "Album Archive",
        children: /* @__PURE__ */ Spicetify.React.createElement(ArchivePanel, null)
      });
      new Spicetify.Topbar.Button("Album Archive", icon, () => {
        void panel.toggle();
        refreshPanel?.();
      }, false, true);
      return;
    }
    const host = document.createElement("div");
    host.id = "album-archive-drawer-root";
    document.body.appendChild(host);
    const root = Spicetify.ReactDOM.createRoot(host);
    let open = false;
    const render = () => root.render(open ? /* @__PURE__ */ Spicetify.React.createElement(Drawer, { onClose: () => {
      open = false;
      render();
    } }) : null);
    new Spicetify.Topbar.Button("Album Archive", icon, () => {
      open = !open;
      render();
    }, false, true);
  })();
})();
