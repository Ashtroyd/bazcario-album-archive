"use client";

import { useState, useTransition, type ComponentProps } from "react";
import { lostConnection } from "@/lib/lostConnection";

/** A form for a server action that answers by redirecting. If the connection drops, the words stay and it says so. */
export function ActionForm({ action, problem, children, ...props }: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  action: (data: FormData) => Promise<unknown>;
  /** What didn't happen, such as "The list wasn’t created." */
  problem: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      {...props}
      // Before the page's script has loaded, the browser posts it.
      action={action as (data: FormData) => void}
      onSubmit={(e) => {
        // React empties a form after its action, even one that failed.
        e.preventDefault();
        if (pending) return;
        const data = new FormData(e.currentTarget);
        setError(null);
        startTransition(async () => {
          const failed = await action(data).then(() => null, lostConnection(problem));
          if (failed) setError(failed.error);
        });
      }}
    >
      {children}
      {error ? <p role="alert" className="form-foot text-danger">{error}</p> : null}
    </form>
  );
}
