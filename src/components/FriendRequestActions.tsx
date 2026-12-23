"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { acceptFriend, removeFriend } from "@/app/actions/friends";
import { lostConnection } from "@/lib/lostConnection";

export function FriendRequestActions({ requestId }: { requestId: string }) {
  const router = useRouter();
  const [state, setState] = useState<"ready" | "declined" | "accepted">("ready");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => () => { mountedRef.current = false; }, []);

  function accept() {
    setError(null);
    setState("accepted");
    startTransition(async () => {
      const formData = new FormData();
      formData.set("id", requestId);
      const result = await acceptFriend(formData).catch(lostConnection("The request was not accepted."));
      if (!mountedRef.current) return;
      if (!result.ok) {
        setState("ready");
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function decline() {
    setError(null);
    setState("declined");
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void (async () => {
        const formData = new FormData();
        formData.set("id", requestId);
        const result = await removeFriend(formData).catch(lostConnection("The request was not declined."));
        if (!mountedRef.current) return;
        if (!result.ok) {
          setState("ready");
          setError(result.error);
          return;
        }
        router.refresh();
      })();
    }, 6000);
  }

  function undo() {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setState("ready");
  }

  if (state === "accepted") {
    return <span role="status" aria-live="polite" className="text-sm font-medium text-muted">{pending ? "Accepting…" : "Accepted"}</span>;
  }

  if (state === "declined") {
    return (
      <div className="flex items-center gap-2 text-sm text-muted">
        <span role="status" aria-live="polite">Request declined</span>
        <button type="button" onClick={undo} className="btn btn-ghost px-3">Undo</button>
      </div>
    );
  }

  return (
    <div className="ml-auto">
      <div className="flex flex-wrap justify-end gap-1">
        <button type="button" onClick={decline} disabled={pending} className="btn btn-ghost px-3 text-muted">Decline</button>
        <button type="button" onClick={accept} disabled={pending} className="btn btn-primary">Accept</button>
      </div>
      {error ? <p role="status" aria-live="polite" className="mt-1 text-xs text-danger">{error}</p> : null}
    </div>
  );
}
