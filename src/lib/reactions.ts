/** Emoji reactions on friends' ratings and listens. */

export const REACTIONS = ["🔥", "❤️", "😮", "🤝", "😂", "👀"] as const;
export type Reaction = (typeof REACTIONS)[number];
export type ReactionTarget = "rating" | "listen";

export const REACTION_LABELS: Record<Reaction, string> = {
  "🔥": "Fire",
  "❤️": "Love",
  "😮": "Surprised",
  "🤝": "Agree",
  "😂": "Funny",
  "👀": "Want to hear it",
};

export function isReaction(value: string): value is Reaction {
  return (REACTIONS as readonly string[]).includes(value);
}

export type ReactionRow = { user_id: string; target_type: string; target_id: string; emoji: string };
export type ReactionCount = { emoji: Reaction; count: number; mine: boolean };

/** Group reactions by target ("rating:<id>"), in the fixed emoji order. */
export function summarizeReactions(rows: ReactionRow[], me: string): Map<string, ReactionCount[]> {
  const byTarget = new Map<string, Map<Reaction, { count: number; mine: boolean }>>();
  for (const row of rows) {
    if (!isReaction(row.emoji)) continue;
    const key = `${row.target_type}:${row.target_id}`;
    const counts = byTarget.get(key) ?? new Map();
    const entry = counts.get(row.emoji) ?? { count: 0, mine: false };
    entry.count += 1;
    if (row.user_id === me) entry.mine = true;
    counts.set(row.emoji, entry);
    byTarget.set(key, counts);
  }
  const out = new Map<string, ReactionCount[]>();
  for (const [key, counts] of byTarget) {
    out.set(
      key,
      REACTIONS.filter((e) => counts.has(e)).map((e) => ({ emoji: e, ...counts.get(e)! })),
    );
  }
  return out;
}
