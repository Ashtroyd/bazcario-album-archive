"use client";

import { useOptimistic, useRef, useTransition } from "react";
import { addComment, deleteComment } from "@/app/actions/comments";
import { Avatar } from "@/components/Avatar";
import { IconTrash } from "@/components/icons";
import { formatDate } from "@/lib/utils";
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
}: {
  initialComments: CommentRow[];
  targetType: CommentTarget;
  targetId: string;
  revalidate: string;
  me: { id: string; name: string | null; avatar: string | null };
  /** Placeholder for the input, e.g. "Comment on this track…". */
  placeholder?: string;
}) {
  const [comments, applyOptimistic] = useOptimistic(initialComments, reducer);
  const [, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  function submit(formData: FormData) {
    const body = String(formData.get("body") || "").trim();
    if (!body) return;
    unsent.delete(targetId);
    formRef.current?.reset();

    startTransition(async () => {
      applyOptimistic({
        type: "add",
        comment: {
          id: `temp-${Date.now()}`,
          body,
          created_at: new Date().toISOString(),
          user_id: me.id,
          author: { display_name: me.name, avatar_url: me.avatar },
        },
      });
      const fd = new FormData();
      fd.set("target_type", targetType);
      fd.set("target_id", targetId);
      fd.set("body", body);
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
    <div className="space-y-4">
      <form
        ref={formRef}
        action={submit}
        className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
      >
        <input
          name="body"
          required
          maxLength={2000}
          placeholder={placeholder}
          aria-label="Comment"
          ref={(field) => {
            if (field && !field.value) field.value = unsent.get(targetId) ?? "";
          }}
          onChange={(e) => unsent.set(targetId, e.target.value)}
          autoComplete="off"
          className="input"
        />
        <button type="submit" className="btn btn-outline">
          Post
        </button>
      </form>

      {comments.length === 0 ? (
        <p className="px-4 text-sm text-muted">No comments yet. Start the thread.</p>
      ) : (
        <ul className="space-y-3.5">
          {comments.map((c) => (
            <li key={c.id} className="flex gap-3">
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
                  className="-my-1 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-ivory hover:text-danger"
                >
                  <IconTrash size={18} />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
