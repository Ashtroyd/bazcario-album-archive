"use client";

import { useState } from "react";
import { toggleReaction } from "@/app/actions/reactions";
import { REACTIONS, REACTION_LABELS, type Reaction, type ReactionCount, type ReactionTarget } from "@/lib/reactions";
import { cn } from "@/lib/utils";

function applyToggle(counts: ReactionCount[], emoji: Reaction): ReactionCount[] {
  const current = counts.find((c) => c.emoji === emoji);
  if (current?.mine) {
    return counts
      .map((c) => (c.emoji === emoji ? { ...c, count: c.count - 1, mine: false } : c))
      .filter((c) => c.count > 0);
  }
  const next = current
    ? counts.map((c) => (c.emoji === emoji ? { ...c, count: c.count + 1, mine: true } : c))
    : [...counts, { emoji, count: 1, mine: true }];
  return REACTIONS.flatMap((e) => next.filter((c) => c.emoji === e));
}

/** Emoji reactions under a friend's rating or listen. */
export function ReactionBar({
  target,
  initial,
}: {
  target: { type: ReactionTarget; id: string };
  initial: ReactionCount[];
}) {
  const [counts, setCounts] = useState(initial);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function react(emoji: Reaction) {
    const before = counts;
    setCounts(applyToggle(counts, emoji));
    setOpen(false);
    setError(null);
    try {
      const result = await toggleReaction({ targetType: target.type, targetId: target.id, emoji });
      if (!result.ok) {
        setCounts(before);
        setError(result.error);
      }
    } catch {
      setCounts(before);
      setError("Couldn't save your reaction. Check your connection.");
    }
  }

  return (
    <div className="mt-2 border-t border-line pt-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {counts.map((c) => (
          <button
            key={c.emoji}
            type="button"
            onClick={() => react(c.emoji)}
            aria-pressed={c.mine}
            aria-label={`${REACTION_LABELS[c.emoji]}: ${c.count}${c.mine ? ", including you" : ""}`}
            className={cn(
              "inline-flex min-h-8 items-center gap-1 rounded-full border px-2 text-sm transition-colors",
              c.mine ? "border-accent/50 bg-accent-soft text-ink" : "border-line bg-surface text-body hover:bg-ivory",
            )}
          >
            <span aria-hidden>{c.emoji}</span>
            <span className="text-xs tabular-nums">{c.count}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex min-h-8 items-center rounded-full px-2.5 text-xs font-medium text-muted transition-colors hover:bg-ivory hover:text-ink"
        >
          {open ? "Close" : counts.length === 0 ? "React" : "+"}
        </button>
      </div>
      {open ? (
        <div role="group" aria-label="Choose a reaction" className="mt-1.5 flex flex-wrap gap-1">
          {REACTIONS.map((emoji) => {
            const mine = counts.some((c) => c.emoji === emoji && c.mine);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => react(emoji)}
                aria-pressed={mine}
                aria-label={REACTION_LABELS[emoji]}
                title={REACTION_LABELS[emoji]}
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full text-lg transition-transform hover:scale-110",
                  mine ? "bg-accent-soft" : "bg-ivory",
                )}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      ) : null}
      {error ? <p role="alert" className="mt-1 text-xs text-accent">{error}</p> : null}
    </div>
  );
}
