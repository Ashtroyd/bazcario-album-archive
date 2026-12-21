import { ArchiveApiError, getAccount, reportPlaying, reportStopped, saveSharing, type ExtensionAccount } from "./api";
import { readPlayingTrack } from "./player";
import { nextReport, type LastReport } from "./reporting";
import { loadConfig, type ExtensionConfig } from "./storage";

/** Null until known, or when the site is too old to offer sharing. */
export type Sharing = { on: boolean; activityHidden: boolean } | null;

const TICK_MS = 30_000;
/** Skipping through songs shouldn't share each one. */
const SETTLE_MS = 8_000;
/** How often to notice sharing being switched on from the website. */
const RECHECK_MS = 10 * 60_000;

let sharing: Sharing = null;
let checkedAt = 0;
let token: string | null = null;
let rejected = false;
let last: LastReport = null;
let settledAt = 0;
let busy = false;
const listeners = new Set<() => void>();

export const getSharing = (): Sharing => sharing;

export function onSharingChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setSharing(next: Sharing) {
  sharing = next;
  checkedAt = Date.now();
  listeners.forEach((listener) => listener());
}

/** Keep the switch right whenever the account is loaded. */
export function noteAccount(account: Pick<ExtensionAccount, "shareListening" | "activityHidden">) {
  setSharing(
    typeof account.shareListening === "boolean"
      ? { on: account.shareListening, activityHidden: account.activityHidden === true }
      : null,
  );
}

export async function changeSharing(config: ExtensionConfig, share: boolean) {
  noteAccount(await saveSharing(config, share));
  last = null;
  void tick();
}

async function report(config: ExtensionConfig) {
  if (checkedAt === 0 || (!sharing?.on && Date.now() - checkedAt > RECHECK_MS)) noteAccount(await getAccount(config));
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
    now,
  );
  if (next === "stopped") {
    await reportStopped(config);
    last = null;
  } else if (next === "playing" && track) {
    const result = await reportPlaying(config, { ...track, remainingMs });
    if (result.sharing) last = { trackId: track.spotifyTrackId, endsAt: now + remainingMs };
    // Switched off on the website since we last looked.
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
    // A revoked token stays revoked. Anything else is tried again next time.
    if (caught instanceof ArchiveApiError && caught.status === 401) rejected = true;
  } finally {
    busy = false;
  }
}

/** Runs for as long as Spotify is open, whether or not the panel is. */
export function startSharing() {
  const settle = () => {
    settledAt = Date.now() + SETTLE_MS;
    window.setTimeout(() => void tick(), SETTLE_MS + 50);
  };
  Spicetify.Player.addEventListener("songchange", settle);
  Spicetify.Player.addEventListener("onplaypause", settle);
  window.setInterval(() => void tick(), TICK_MS);
  settle();
}
