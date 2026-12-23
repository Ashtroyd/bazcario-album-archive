/**
 * Whether you've earned friends' scores for a track. A score still on its way counts, but
 * once a save has failed only the score the server holds does, until a save gets through.
 */
export function friendsRevealed({ entered, stored, failed }: {
  /** The score on the page. */
  entered: number | null;
  /** The last score the server confirmed. */
  stored: number | null;
  /** The last save to finish didn't work. */
  failed: boolean;
}): boolean {
  return (failed ? stored : entered) != null;
}
