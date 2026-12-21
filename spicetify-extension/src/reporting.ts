/** What the player is doing at one moment. */
export type Moment = {
  /** Null for podcasts, local files, adverts, or nothing loaded. */
  trackId: string | null;
  playing: boolean;
  remainingMs: number;
};

/** The last thing Album Archive was told; null once it knows playback stopped. */
export type LastReport = { trackId: string; endsAt: number } | null;

/** Out by more than this means a seek, a repeat or a resume worth reporting. */
const DRIFT_MS = 30_000;

/**
 * Whether Album Archive needs telling: only when the track, or when it will
 * finish, has changed. A track left alone is reported once.
 */
export function nextReport(last: LastReport, moment: Moment, now: number): "playing" | "stopped" | null {
  if (!moment.trackId || !moment.playing) return last ? "stopped" : null;
  if (last?.trackId !== moment.trackId) return "playing";
  return Math.abs(now + moment.remainingMs - last.endsAt) > DRIFT_MS ? "playing" : null;
}
