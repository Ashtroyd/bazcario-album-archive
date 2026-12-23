"use client";

import { useRef, useState, useTransition, type ComponentProps } from "react";
import { lostConnection } from "@/lib/lostConnection";

/** A form for a server action that answers by redirecting. If the connection drops, the words stay and it says so. */
export function ActionForm({ action, problem, latest = false, children, ...props }: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: (data: FormData) => Promise<unknown>;
  /** What didn't happen, such as "The list wasn’t created." */
  problem: string;
  /** For a form that saves as you choose: submitting again while it saves sends the newest choice next. Otherwise a second submit is ignored. */
  latest?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const sending = useRef(false);
  const waiting = useRef<FormData | null>(null);
  return (
    <form
      {...props}
      // Before the page's script has loaded, the browser posts it.
      action={action as (data: FormData) => void}
      onSubmit={(e) => {
        // React empties a form after its action, even one that failed.
        e.preventDefault();
        if (!latest && (pending || sending.current)) return;
        waiting.current = new FormData(e.currentTarget);
        setError(null);
        if (sending.current) return;
        sending.current = true;
        startTransition(async () => {
          try {
            // One at a time, so an older choice can't land after a newer one.
            while (waiting.current) {
              const data = waiting.current;
              waiting.current = null;
              const failed = await action(data).then(() => null, lostConnection(problem));
              if (!waiting.current) setError(failed?.error ?? null);
            }
          } finally {
            sending.current = false;
          }
        });
      }}
    >
      {children}
      {error ? <p role="alert" className="form-foot text-danger">{error}</p> : null}
    </form>
  );
}
