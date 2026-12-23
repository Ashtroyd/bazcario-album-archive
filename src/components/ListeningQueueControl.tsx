"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setListeningQueue } from "@/app/actions/listening-queue";
import { IconCheck } from "@/components/icons";
import { cn } from "@/lib/utils";
import { QUEUE_LABELS, type QueueStatus } from "@/lib/listening-queue";

export function ListeningQueueControl({ albumId, initialStatus, rated = false, progress, compact = false }: { albumId: string; initialStatus: QueueStatus | null; rated?: boolean; progress?: { complete: boolean; label: string }; compact?: boolean }) {
  const [status, setStatus] = useState(initialStatus);
  const [previous, setPrevious] = useState(initialStatus);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  if (previous !== initialStatus) { setPrevious(initialStatus); setStatus(initialStatus); }
  function save(next: QueueStatus | null) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await setListeningQueue(albumId, next);
        if (!result.ok) { setError(result.error); return; }
        setStatus(next); router.refresh();
      } catch { setError("Your queue wasn’t updated. Check your connection and try again."); }
    });
  }
  if (rated && progress && !progress.complete) return <p className="text-xs text-muted">Still scoring · {progress.label}</p>;
  if (rated) return <p className="text-xs text-sage">Rated · your score is saved</p>;
  if (compact) return (
    <div role="status">
      {status ? <p className="flex min-h-11 items-center text-sm text-muted dense:min-h-9">In Your Queue</p>
        : <button type="button" disabled={pending} onClick={() => save("want")} className="btn btn-outline">{pending ? "Saving…" : "Save for Later"}</button>}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
  const choice = (value: QueueStatus) => (
    <button type="button" aria-pressed={status === value} disabled={pending} onClick={() => save(status === value ? null : value)} className={cn("btn btn-outline", status === value && "text-accent-ink hover:bg-ivory")}>
      {status === value ? <IconCheck size={16} /> : null}
      {QUEUE_LABELS[value]}
    </button>
  );
  return <div className="text-center">
    <div role="group" aria-label="Your listening queue" className="flex flex-wrap items-center justify-center gap-2">{choice("want")}{choice("listening")}</div>
    <p role="status" className={`mt-2 text-sm ${error ? "text-danger" : "text-muted"}`}>
      {error ?? (pending ? "Saving…" : status ? "In your queue. Tap again to remove it." : "Or save it for later.")}
    </p>
  </div>;
}
