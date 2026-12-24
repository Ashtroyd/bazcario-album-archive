import {
  ArchiveApiError,
  getAccount,
  getCurrent,
  getSongRating,
  importAlbum,
  type ExtensionAccount,
  type ReadyTrack,
  type SongRatingResponse,
} from "./api";
import { changeSharing, getSharing, noteAccount, onSharingChange, startSharing } from "./listening";
import { readPlayingTrack, type PlayingTrack } from "./player";
import {
  clearConfig,
  DEFAULT_SITE_URL,
  loadConfig,
  saveConfig,
  type ExtensionConfig,
} from "./storage";
import type { Editor } from "./editor";
import { findAlbumEditor, findSongEditor, friendlyError, ScoreFields, takeAlbumTrack, takeSong, useEditor } from "./scoreFields";
import { PANEL_STYLES } from "./styles";
import type { ChangeEvent, FormEvent } from "react";

let React: typeof import("react");
/** Reads the playing track again, while a panel is up. */
let refreshPanel: (() => void) | null = null;

function ConnectionForm({ onConnect }: { onConnect: (config: ExtensionConfig) => Promise<void> }) {
  const [siteUrl, setSiteUrl] = React.useState(DEFAULT_SITE_URL);
  const [token, setToken] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [connecting, setConnecting] = React.useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const normalizedUrl = new URL(siteUrl.trim());
      const local = normalizedUrl.hostname === "127.0.0.1" || normalizedUrl.hostname === "localhost";
      if (normalizedUrl.protocol !== "https:" && !(local && normalizedUrl.protocol === "http:")) {
        throw new Error("invalid URL");
      }
      if (!token.trim().startsWith("baa_ext_")) throw new Error("invalid token");
      setConnecting(true);
      setError(null);
      await onConnect({ siteUrl: normalizedUrl.origin, token: token.trim() });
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

  return (
    <div className="baa-panel">
      <div className="baa-empty">
        <div className="baa-empty-mark">A</div>
        <div className="baa-kicker">One-time setup</div>
        <h2 className="baa-title">Connect your archive</h2>
        <p>Create a Spotify extension token from your Album Archive profile, then paste it here.</p>
      </div>
      <form onSubmit={submit}>
        <label className="baa-section-label">
          Album Archive URL
          <input
            className="baa-config-input"
            value={siteUrl}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setSiteUrl(event.target.value)}
            inputMode="url"
          />
        </label>
        <label className="baa-section-label baa-section">
          Connection token
          <input
            className="baa-config-input"
            type="password"
            value={token}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setToken(event.target.value)}
            placeholder="baa_ext_…"
            autoComplete="off"
          />
        </label>
        {error && <div className="baa-error">{error}</div>}
        <div className="baa-actions">
          <button className="baa-button" type="submit" disabled={connecting}>
            {connecting ? "Checking…" : "Connect"}
          </button>
          <a className="baa-link" href={`${siteUrl.replace(/\/$/, "")}/profile`} target="_blank" rel="noreferrer">
            Open profile
          </a>
        </div>
      </form>
    </div>
  );
}

function accountInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "A";
  return words.slice(0, 2).map((word) => word[0]).join("").toUpperCase();
}

/** Off until the listener turns it on; hidden when the site can't do it yet. */
function ShareSwitch() {
  const [sharing, setSharing] = React.useState(getSharing);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => onSharingChange(() => setSharing(getSharing())), []);
  if (!sharing) return null;

  async function toggle(event: ChangeEvent<HTMLInputElement>) {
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

  return (
    <div className="baa-share">
      <label>
        <input type="checkbox" role="switch" checked={sharing.on} disabled={saving} onChange={toggle} />
        <span>
          <strong>Share what I’m playing</strong>
          <small>
            {sharing.on && sharing.activityHidden
              ? "Paused: “Hide my activity” is on in your profile."
              : "Friends see your current or last track on Album Archive."}
          </small>
        </span>
      </label>
      {error && <div className="baa-error">{error}</div>}
    </div>
  );
}

function AccountCue({
  account,
  onChange,
}: {
  account: ExtensionAccount;
  onChange: () => void;
}) {
  return (
    <>
      <div className="baa-account" aria-label={`Ratings save to ${account.displayName}`}>
        <div className="baa-account-avatar" aria-hidden="true">
          <span>{accountInitials(account.displayName)}</span>
          {account.avatarUrl && <img src={account.avatarUrl} alt="" />}
        </div>
        <div className="baa-account-copy">
          <span>Saving to</span>
          <strong title={account.displayName}>{account.displayName}</strong>
        </div>
        <button type="button" onClick={onChange} aria-label={`Change from ${account.displayName}`}>
          Change
        </button>
      </div>
      <ShareSwitch />
    </>
  );
}

function EmptyState({
  title,
  body,
  account,
  onChangeAccount,
}: {
  title: string;
  body: string;
  account?: ExtensionAccount | null;
  onChangeAccount?: () => void;
}) {
  return (
    <div className="baa-panel">
      {account && onChangeAccount && <AccountCue account={account} onChange={onChangeAccount} />}
      <div className="baa-empty">
        <div className="baa-empty-mark">♪</div>
        <div className="baa-kicker">Album Archive</div>
        <h2 className="baa-title">{title}</h2>
        <p>{body}</p>
      </div>
    </div>
  );
}

function ModeSwitch({
  mode,
  onChange,
}: {
  mode: "song" | "album";
  onChange: (mode: "song" | "album") => void;
}) {
  return (
    <div className="baa-mode" role="tablist" aria-label="Rating type">
      <button type="button" role="tab" aria-selected={mode === "song"} onClick={() => onChange("song")}>
        Song
      </button>
      <button type="button" role="tab" aria-selected={mode === "album"} onClick={() => onChange("album")}>
        Album track
      </button>
    </div>
  );
}

function RatingPanel({
  editor,
  playing,
  onCleared,
  onDisconnect,
  account,
  mode,
  onModeChange,
}: {
  editor: Editor<ReadyTrack>;
  playing: PlayingTrack;
  onCleared: () => void;
  onDisconnect: () => void;
  account: ExtensionAccount;
  mode: "song" | "album";
  onModeChange: (mode: "song" | "album") => void;
}) {
  const { data, status } = useEditor(editor, onCleared);
  return (
    <div className="baa-panel">
      <AccountCue account={account} onChange={onDisconnect} />
      <ModeSwitch mode={mode} onChange={onModeChange} />
      <div style={{ display: "flex", alignItems: "start", gap: "8px" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="baa-kicker">Now rating</div>
          <h2 className="baa-title">{data.album.title}</h2>
          <p className="baa-subtitle">{data.album.artist}</p>
        </div>
      </div>

      {playing.imageUrl && <img className="baa-cover" src={playing.imageUrl} alt="" />}

      <div className="baa-trackline">
        <span className="baa-track-number">{String(data.track.order).padStart(2, "0")}</span>
        <span className="baa-track-name" title={data.track.name}>{data.track.name}</span>
      </div>

      <ScoreFields editor={editor} id="baa-score" name={`Rating for ${data.track.name}`} notePlaceholder="What stands out?" />
      <div className="baa-overall">
        <span>Album average</span>
        <strong>{data.album.overallRating == null ? "—" : data.album.overallRating.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}</strong>
      </div>
      <div className="baa-actions">
        <a className="baa-link" href={data.album.archiveUrl} target="_blank" rel="noreferrer">Open full album</a>
        <span className="baa-status">{status === "saving" ? "Saving…" : status === "saved" ? "✓ Saved" : ""}</span>
      </div>
    </div>
  );
}

function SingleSongPanel({
  editor,
  playing,
  config,
  onCleared,
  onDisconnect,
  account,
  mode,
  onModeChange,
}: {
  editor: Editor<SongRatingResponse>;
  playing: PlayingTrack;
  config: ExtensionConfig;
  onCleared: () => void;
  onDisconnect: () => void;
  account: ExtensionAccount;
  mode: "song" | "album";
  onModeChange: (mode: "song" | "album") => void;
}) {
  const { data, status } = useEditor(editor, onCleared);
  const saved = data.status === "ready" ? data.song : null;

  return (
    <div className="baa-panel">
      <AccountCue account={account} onChange={onDisconnect} />
      <ModeSwitch mode={mode} onChange={onModeChange} />
      <div style={{ display: "flex", alignItems: "start", gap: "8px" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="baa-kicker">Standalone song</div>
          <h2 className="baa-title">{saved?.title ?? playing.trackName}</h2>
          <p className="baa-subtitle">{saved?.artist ?? playing.artistName}</p>
        </div>
      </div>

      {playing.imageUrl && <img className="baa-cover" src={playing.imageUrl} alt="" />}
      <p className="baa-song-album">{saved?.albumTitle ?? playing.albumName}</p>

      <ScoreFields editor={editor} id="baa-song-score" name={`Standalone rating for ${playing.trackName}`} notePlaceholder="What makes this song stick?" />
      <div className="baa-actions">
        <a className="baa-link" href={`${config.siteUrl}/songs`} target="_blank" rel="noreferrer">Open song library</a>
        <span className="baa-status">{status === "saving" ? "Saving…" : status === "saved" ? "✓ Saved" : ""}</span>
      </div>
    </div>
  );
}

/** What the archive said about one track. It never stands in for another track or connection. */
type Loaded = {
  spotifyTrackId: string;
  config: ExtensionConfig;
  /** Null when the album or track isn't linked yet. */
  track: Editor<ReadyTrack> | null;
  song: Editor<SongRatingResponse>;
};

function ArchivePanel() {
  const [config, setConfig] = React.useState<ExtensionConfig | null>(() => loadConfig());
  const [account, setAccount] = React.useState<ExtensionAccount | null>(null);
  const [showSettings, setShowSettings] = React.useState(false);
  const [playing, setPlaying] = React.useState<PlayingTrack | null>(() => readPlayingTrack());
  const [answer, setAnswer] = React.useState<Loaded | null>(null);
  const [mode, setMode] = React.useState<"song" | "album">("album");
  const [loading, setLoading] = React.useState(false);
  const [importing, setImporting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [accountError, setAccountError] = React.useState<string | null>(null);
  const [accountAttempt, setAccountAttempt] = React.useState(0);
  const requestVersionRef = React.useRef(0);

  const loaded = playing && answer?.spotifyTrackId === playing.spotifyTrackId && answer.config === config ? answer : null;

  /** `again`: the panel already shows this track, so a failed read leaves it as it is. */
  async function load(track: PlayingTrack, activeConfig: ExtensionConfig, again = false) {
    const { spotifyTrackId } = track;
    requestVersionRef.current += 1;
    const version = requestVersionRef.current;
    const readAt = {
      track: findAlbumEditor(activeConfig, spotifyTrackId)?.version() ?? 0,
      song: findSongEditor(activeConfig, spotifyTrackId)?.version() ?? 0,
    };
    setLoading(true);
    if (!again) setError(null);
    try {
      const [albumResult, songResult] = await Promise.all([
        getCurrent(activeConfig, track.spotifyAlbumId, spotifyTrackId),
        getSongRating(activeConfig, spotifyTrackId),
      ]);
      if (version === requestVersionRef.current) {
        setAnswer({
          spotifyTrackId,
          config: activeConfig,
          track: albumResult.status === "ready" ? takeAlbumTrack(activeConfig, spotifyTrackId, albumResult, readAt.track) : null,
          song: takeSong(activeConfig, spotifyTrackId, track.trackName, songResult, readAt.song),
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

  // Scores may have changed on another device while Spotify was in the background or the panel was closed.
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
    void getAccount(config)
      .then((next) => {
        if (active) {
          noteAccount(next);
          setAccount(next);
          setAccountError(null);
        }
      })
      .catch((caught) => {
        if (active) setAccountError(friendlyError(caught));
      });
    return () => {
      active = false;
    };
  }, [config, account, accountAttempt]);

  React.useEffect(() => {
    if (playing && config) void load(playing, config);
    return () => {
      // A late answer for the last track is dropped.
      requestVersionRef.current += 1;
    };
  }, [playing, config]);

  async function connect(next: ExtensionConfig) {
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

  if (!config || showSettings) return <ConnectionForm onConnect={connect} />;
  if (accountError && !account) {
    return (
      <div className="baa-panel">
        <div className="baa-empty">
          <div className="baa-empty-mark">!</div>
          <h2 className="baa-title">Account check failed</h2>
          <p>{accountError}</p>
          <div className="baa-actions" style={{ justifyContent: "center" }}>
            <button className="baa-button" type="button" onClick={() => { setAccountError(null); setAccountAttempt((value) => value + 1); }}>Try again</button>
            <button className="baa-button baa-button-secondary" type="button" onClick={disconnect}>Reconnect</button>
          </div>
        </div>
      </div>
    );
  }
  if (!playing) return <EmptyState title="Play an album" body="The current track will appear here when Spotify starts playing an album." account={account} onChangeAccount={() => setShowSettings(true)} />;
  if (loading && !loaded) return <EmptyState title="Finding this track" body={`${playing.trackName} · ${playing.artistName}`} account={account} onChangeAccount={() => setShowSettings(true)} />;
  if (error && !loaded) {
    return (
      <div className="baa-panel">
        {account && <AccountCue account={account} onChange={() => setShowSettings(true)} />}
        <div className="baa-empty">
          <div className="baa-empty-mark">!</div>
          <h2 className="baa-title">Connection interrupted</h2>
          <p>{error}</p>
          <div className="baa-actions" style={{ justifyContent: "center" }}>
            <button className="baa-button" type="button" onClick={() => void load(playing, config)}>Try again</button>
            <button className="baa-button baa-button-secondary" type="button" onClick={disconnect}>Reconnect</button>
          </div>
        </div>
      </div>
    );
  }
  if (mode === "song" && loaded) {
    if (!account) return <EmptyState title="Confirming your account" body="Checking where your ratings will be saved…" />;
    return (
      <SingleSongPanel
        key={`song ${playing.spotifyTrackId}`}
        editor={loaded.song}
        playing={playing}
        config={config}
        onCleared={refresh}
        onDisconnect={() => setShowSettings(true)}
        account={account}
        mode={mode}
        onModeChange={setMode}
      />
    );
  }
  if (loaded && !loaded.track) {
    if (!account) return <EmptyState title="Confirming your account" body="Checking where your ratings will be saved…" />;
    return (
      <div className="baa-panel">
        <AccountCue account={account} onChange={() => setShowSettings(true)} />
        <ModeSwitch mode={mode} onChange={setMode} />
        {playing.imageUrl && <img className="baa-cover" src={playing.imageUrl} alt="" />}
        <div className="baa-kicker">Not linked yet</div>
        <h2 className="baa-title">{playing.albumName}</h2>
        <p className="baa-subtitle">{playing.artistName}</p>
        <p style={{ marginTop: "16px", color: "var(--baa-muted)", fontSize: "12px", lineHeight: 1.5 }}>
          Add this Spotify edition to rate its tracks in Album Archive. An exact existing album will be linked automatically.
        </p>
        {error && <div className="baa-error">{error}</div>}
        <div className="baa-actions">
          <button className="baa-button" type="button" disabled={importing} onClick={() => void addAlbum()}>
            {importing ? "Adding…" : "Add to Archive"}
          </button>
        </div>
      </div>
    );
  }
  if (loaded?.track) {
    if (!account) return <EmptyState title="Confirming your account" body="Checking where your ratings will be saved…" />;
    return (
      <RatingPanel
        key={`track ${playing.spotifyTrackId}`}
        editor={loaded.track}
        playing={playing}
        onCleared={refresh}
        onDisconnect={() => setShowSettings(true)}
        account={account}
        mode={mode}
        onModeChange={setMode}
      />
    );
  }
  return <EmptyState title="Opening your archive" body="Loading the current track…" />;
}

function addStyles() {
  if (document.getElementById("album-archive-extension-styles")) return;
  const style = document.createElement("style");
  style.id = "album-archive-extension-styles";
  style.textContent = PANEL_STYLES;
  document.head.appendChild(style);
}

function Drawer({ onClose }: { onClose: () => void }) {
  return (
    <aside className="baa-drawer" aria-label="Album Archive">
      <header className="baa-drawer-header">
        <span>Album Archive</span>
        <button type="button" onClick={onClose} aria-label="Close Album Archive">×</button>
      </header>
      <div className="baa-drawer-scroll">
        <ArchivePanel />
      </div>
    </aside>
  );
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
      children: <ArchivePanel />,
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
  const render = () => root.render(open ? <Drawer onClose={() => { open = false; render(); }} /> : null);
  new Spicetify.Topbar.Button("Album Archive", icon, () => {
    open = !open;
    render();
  }, false, true);
})();
