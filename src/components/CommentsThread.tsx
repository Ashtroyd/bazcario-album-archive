"use client";

import { useOptimistic, useState, useTransition } from "react";
import { addComment, deleteComment } from "@/app/actions/comments";
import { Avatar } from "@/components/Avatar";
import { IconTrash } from "@/components/icons";
import { cn, formatDate } from "@/lib/utils";
import type { CommentTarget } from "@/lib/types";

export type CommentRow = {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  author: { display_name: string | null; avatar_url: string | null } | null;
};

/** Words typed but not posted, so closing a sheet or leaving the page doesn't lose them. */
const unsent = new Map<string, string>();

type Action =
  | { type: "add"; comment: CommentRow }
  | { type: "remove"; id: string };

function reducer(state: CommentRow[], action: Action): CommentRow[] {
  switch (action.type) {
    case "add":
      return [...state, action.comment];
    case "remove":
      return state.filter((c) => c.id !== action.id);
  }
}

export function CommentsThread({
  initialComments,
  targetType,
  targetId,
  revalidate,
  me,
  placeholder = "Add a comment…",
  groupClassName,
}: {
  initialComments: CommentRow[];
  targetType: CommentTarget;
  targetId: string;
  revalidate: string;
  me: { id: string; name: string | null; avatar: string | null };
  /** Placeholder for the input, e.g. "Comment on this track…". */
  placeholder?: string;
  /** For the group of rows, e.g. a grey fill inside a sheet. */
  groupClassName?: string;
}) {
  const [comments, applyOptimistic] = useOptimistic(initialComments, reducer);
  const [, startTransition] = useTransition();
  const [body, setBody] = useState(() => unsent.get(targetId) ?? "");

  function submit() {
    const words = body.trim();
    if (!words) return;
    unsent.delete(targetId);
    setBody("");

    startTransition(async () => {
      applyOptimistic({
        type: "add",
        comment: {
          id: `temp-${Date.now()}`,
          body: words,
          created_at: new Date().toISOString(),
          user_id: me.id,
          author: { display_name: me.name, avatar_url: me.avatar },
        },
      });
      const fd = new FormData();
      fd.set("target_type", targetType);
      fd.set("target_id", targetId);
      fd.set("body", words);
      fd.set("revalidate", revalidate);
      await addComment(fd);
    });
  }

  function remove(id: string) {
    startTransition(async () => {
      applyOptimistic({ type: "remove", id });
      const fd = new FormData();
      fd.set("id", id);
      fd.set("revalidate", revalidate);
      await deleteComment(fd);
    });
  }

  return (
    <div>
      <ul className={cn("list-group", groupClassName)}>
        {comments.map((c) => (
          <li key={c.id} className="flex gap-3 py-2.5 pr-2 pl-4">
            <Avatar url={c.author?.avatar_url} name={c.author?.display_name} size={36} />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-sm font-semibold text-ink">{c.author?.display_name ?? "User"}</span>
                <span className="text-xs text-muted">{formatDate(c.created_at)}</span>
              </p>
              <p className="text-base break-words whitespace-pre-wrap text-body dense:text-sm">{c.body}</p>
            </div>
            {c.user_id === me.id ? (
              <button
                type="button"
                onClick={() => remove(c.id)}
                aria-label="Delete your comment"
                title="Delete"
                className="-my-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-ivory hover:text-danger"
              >
                <IconTrash size={18} />
              </button>
            ) : null}
          </li>
        ))}
        <li>
          <form action={submit} className="form-row flex-nowrap pr-1" data-text>
            <input
              name="body"
              required
              maxLength={2000}
              placeholder={placeholder}
              aria-label="Comment"
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                unsent.set(targetId, e.target.value);
              }}
              autoComplete="off"
              className="form-value"
            />
            <button type="submit" aria-disabled={!body.trim()} className="min-h-11 shrink-0 cursor-pointer rounded-full px-3 font-semibold text-accent-ink aria-disabled:text-muted dense:min-h-9">
              Post
            </button>
          </form>
        </li>
      </ul>
      {comments.length === 0 ? <p className="form-foot">No comments yet. Start the thread.</p> : null}
    </div>
  );
}
