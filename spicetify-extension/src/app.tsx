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
import { IconAlert, IconChevron, IconClose, IconMusic } from "./icons";
import { addStyles } from "./styles";
import type { ChangeEvent, FormEvent, ReactNode } from "react";

let React: typeof import("react");
/** Reads the playing track again, while a panel is up. */
let refreshPanel: (() => void) | null = null;

function ConnectionForm({ onConnect, onCancel }: {
  onConnect: (config: ExtensionConfig) => Promise<void>;
  /** Only when there is a connection to go back to. */
  onCancel?: () => void;
}) {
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
      <Message icon={<IconMusic />} title="Connect Your Archive">
        Create a Spotify extension token on your Album Archive profile, then paste it here.
      </Message>
      <form onSubmit={submit}>
        <div className="baa-group">
          <label className="baa-row">
            <span className="baa-row-label">Site</span>
            <input
              className="baa-field"
              value={siteUrl}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setSiteUrl(event.target.value)}
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
            />
          </label>
          <label className="baa-row">
            <span className="baa-row-label">Token</span>
            <input
              className="baa-field"
              type="password"
              value={token}
              onChange={(event: ChangeEvent<HTMLInputElement>) => setToken(event.target.value)}
              placeholder="baa_ext_…"
              autoComplete="off"
            />
          </label>
        </div>
        {error && <p className="baa-error" role="alert">{error}</p>}
        <div className="baa-buttons">
          <button className="baa-button" type="submit" disabled={connecting}>
            {connecting ? "Connecting…" : "Connect"}
          </button>
          {onCancel && <button className="baa-button baa-button-grey" type="button" onClick={onCancel}>Cancel</button>}
        </div>
        <a className="baa-link" href={`${siteUrl.replace(/\/$/, "")}/profile`} target="_blank" rel="noreferrer">
          Open Your Profile
        </a>
      </form>
    </div>
  );
}

/** A picture, a title and a sentence, for when there is nothing to score. */
function Message({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="baa-message">
      <div className="baa-message-icon">{icon}</div>
      <h2 className="baa-title">{title}</h2>
      <p>{children}</p>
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
    <>
      <label className="baa-row">
        <span className="baa-row-label baa-row-grow">Share What I’m Playing</span>
        <input className="baa-switch" type="checkbox" role="switch" checked={sharing.on} disabled={saving} onChange={toggle} />
      </label>
      <p className="baa-row-foot">
        {sharing.on && sharing.activityHidden
          ? "Paused: “Hide My Activity” is on in your profile."
          : "Friends see your current or last track on Album Archive."}
      </p>
      {error && <p className="baa-error baa-row-foot" role="alert">{error}</p>}
    </>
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
    <div className="baa-group baa-account">
      <div className="baa-row">
        <div className="baa-avatar" aria-hidden="true">
          <span>{accountInitials(account.displayName)}</span>
          {account.avatarUrl && <img src={account.avatarUrl} alt="" />}
        </div>
        <div className="baa-account-name">
          <span>Saving to</span>
          <strong title={account.displayName}>{account.displayName}</strong>
        </div>
        <button className="baa-text-button" type="button" onClick={onChange} aria-label={`Change from ${account.displayName}`}>
          Change
        </button>
      </div>
      <ShareSwitch />
    </div>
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
      <Message icon={<IconMusic />} title={title}>{body}</Message>
      {account && onChangeAccount && <AccountCue account={account} onChange={onChangeAccount} />}
    </div>
  );
}

/** What the scores below are for, centred under its cover as on the album page. */
function Subject({ imageUrl, title, artist, detail }: { imageUrl: string | null; title: string; artist: string; detail: string | null }) {
  return (
    <div className="baa-subject">
      {imageUrl && <img className="baa-cover" src={imageUrl} alt="" />}
      <h2 className="baa-title" title={title}>{title}</h2>
      <p className="baa-artist">{artist}</p>
      {detail && <p className="baa-detail" title={detail}>{detail}</p>}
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
    <div className="baa-segments baa-mode" role="tablist" aria-label="Rating type">
      <button type="button" role="tab" aria-selected={mode === "song"} onClick={() => onChange("song")}>
        Song
      </button>
      <button type="button" role="tab" aria-selected={mode === "album"} onClick={() => onChange("album")}>
        Album Track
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
  const { data } = useEditor(editor, onCleared);
  return (
    <div className="baa-panel">
      <ModeSwitch mode={mode} onChange={onModeChange} />
      <Subject
        imageUrl={playing.imageUrl}
        title={data.track.name}
        artist={data.album.artist}
        detail={`Track ${data.track.order} on ${data.album.title}`}
      />
      <ScoreFields editor={editor} id="baa-score" name={data.track.name} />
      <div className="baa-group">
        <div className="baa-row">
          <span className="baa-row-label baa-row-grow">Album Average</span>
          <strong className="baa-average">{data.album.overallRating == null ? "–" : data.album.overallRating === 10 ? "10" : data.album.overallRating.toFixed(1)}</strong>
        </div>
        <a className="baa-row baa-row-link" href={data.album.archiveUrl} target="_blank" rel="noreferrer">
          <span className="baa-row-grow">Open Full Album</span>
          <IconChevron />
        </a>
      </div>
      <AccountCue account={account} onChange={onDisconnect} />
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
  const { data } = useEditor(editor, onCleared);
  const saved = data.status === "ready" ? data.song : null;

  return (
    <div className="baa-panel">
      <ModeSwitch mode={mode} onChange={onModeChange} />
      <Subject
        imageUrl={playing.imageUrl}
        title={saved?.title ?? playing.trackName}
        artist={saved?.artist ?? playing.artistName}
        detail={saved?.albumTitle ?? playing.albumName}
      />
      <ScoreFields editor={editor} id="baa-song-score" name={playing.trackName} />
      <div className="baa-group">
        <a className="baa-row baa-row-link" href={`${config.siteUrl}/songs`} target="_blank" rel="noreferrer">
          <span className="baa-row-grow">Open Song Library</span>
          <IconChevron />
        </a>
      </div>
      <AccountCue account={account} onChange={onDisconnect} />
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

  if (!config || showSettings) return <ConnectionForm onConnect={connect} onCancel={config ? () => setShowSettings(false) : undefined} />;
  if (accountError && !account) {
    return (
      <div className="baa-panel">
        <Message icon={<IconAlert />} title="Account Check Failed">{accountError}</Message>
        <div className="baa-buttons">
          <button className="baa-button" type="button" onClick={() => { setAccountError(null); setAccountAttempt((value) => value + 1); }}>Try Again</button>
          <button className="baa-button baa-button-grey" type="button" onClick={disconnect}>Reconnect</button>
        </div>
      </div>
    );
  }
  if (!playing) return <EmptyState title="Play an Album" body="The current track will appear here when Spotify starts playing an album." account={account} onChangeAccount={() => setShowSettings(true)} />;
  if (loading && !loaded) return <EmptyState title="Finding This Track" body={`${playing.trackName} · ${playing.artistName}`} account={account} onChangeAccount={() => setShowSettings(true)} />;
  if (error && !loaded) {
    return (
      <div className="baa-panel">
        <Message icon={<IconAlert />} title="Connection Interrupted">{error}</Message>
        <div className="baa-buttons">
          <button className="baa-button" type="button" onClick={() => void load(playing, config)}>Try Again</button>
          <button className="baa-button baa-button-grey" type="button" onClick={disconnect}>Reconnect</button>
        </div>
        {account && <AccountCue account={account} onChange={() => setShowSettings(true)} />}
      </div>
    );
  }
  if (mode === "song" && loaded) {
    if (!account) return <EmptyState title="Confirming Your Account" body="Checking where your ratings will be saved…" />;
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
    if (!account) return <EmptyState title="Confirming Your Account" body="Checking where your ratings will be saved…" />;
    return (
      <div className="baa-panel">
        <ModeSwitch mode={mode} onChange={setMode} />
        <Subject imageUrl={playing.imageUrl} title={playing.albumName} artist={playing.artistName} detail="Not linked yet" />
        <p className="baa-explain">
          Add this Spotify edition to score its tracks. If the album is already in the archive, it’s linked instead.
        </p>
        {error && <p className="baa-error" role="alert">{error}</p>}
        <div className="baa-buttons">
          <button className="baa-button" type="button" disabled={importing} onClick={() => void addAlbum()}>
            {importing ? "Adding…" : "Add to Archive"}
          </button>
        </div>
        <AccountCue account={account} onChange={() => setShowSettings(true)} />
      </div>
    );
  }
  if (loaded?.track) {
    if (!account) return <EmptyState title="Confirming Your Account" body="Checking where your ratings will be saved…" />;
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
  return <EmptyState title="Opening Your Archive" body="Loading the current track…" />;
}

function Drawer({ onClose }: { onClose: () => void }) {
  return (
    <aside className="baa-drawer" aria-label="Album Archive">
      <header className="baa-drawer-header">
        <span>Album Archive</span>
        <button type="button" onClick={onClose} aria-label="Close Album Archive"><IconClose /></button>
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
