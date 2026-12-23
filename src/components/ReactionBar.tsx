"use client";

import { useState } from "react";
import { toggleReaction } from "@/app/actions/reactions";
import { REACTIONS, REACTION_LABELS, type Reaction, type ReactionCount, type ReactionTarget } from "@/lib/reactions";
import { cn } from "@/lib/utils";

/** A ring marks yours; the emoji is the only other colour. */
const MINE = "shadow-[inset_0_0_0_1.5px_var(--accent)]";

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
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {counts.map((c) => (
          <button
            key={c.emoji}
            type="button"
            onClick={() => react(c.emoji)}
            aria-pressed={c.mine}
            aria-label={`${REACTION_LABELS[c.emoji]}: ${c.count}${c.mine ? ", including you" : ""}`}
            className={cn(
              "inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm text-ink transition-colors dense:min-h-8 dense:px-3",
              "bg-ivory hover:bg-line",
              c.mine && `font-semibold ${MINE}`,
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
          aria-label={open || counts.length === 0 ? undefined : "Add a reaction"}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full px-3 text-sm text-muted transition-colors hover:bg-ivory hover:text-ink dense:min-h-8 dense:min-w-8"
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
                  "flex size-11 cursor-pointer items-center justify-center rounded-full text-lg transition-transform hover:scale-110 motion-reduce:transition-none",
                  "bg-ivory",
                  mine && MINE,
                )}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      ) : null}
      {error ? <p role="alert" className="mt-1 text-sm text-danger">{error}</p> : null}
    </div>
  );
}
