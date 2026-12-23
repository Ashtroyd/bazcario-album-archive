/** Height of a track bar out of 100. Low scores and unscored tracks still get a visible stub. */
export const barHeight = (score: number | null) => (score == null ? 7 : Math.max(7, score * 10));
