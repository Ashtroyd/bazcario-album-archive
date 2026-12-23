"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setListeningQueue } from "@/app/actions/listening-queue";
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
  if (compact) return <div><button type="button" disabled={pending || status !== null} onClick={() => save("want")} className="btn btn-outline min-h-9 px-3 py-1 text-xs disabled:opacity-60">{pending ? "Saving…" : status ? `Saved · ${QUEUE_LABELS[status]}` : "Save for later"}</button>{error && <p role="status" className="mt-1 text-xs text-accent">{error}</p>}</div>;
  const choice = (value: QueueStatus) => (
    <button type="button" aria-pressed={status === value} disabled={pending} onClick={() => save(status === value ? null : value)} className={`min-h-11 rounded-full px-4 text-sm font-semibold transition-colors ${status === value ? "bg-ivory text-ink ring-1 ring-line-strong" : "text-body hover:bg-ivory hover:text-ink"}`}>
      {QUEUE_LABELS[value]}
    </button>
  );
  return <div className="text-center">
    <div role="group" aria-label="Your listening queue" className="flex flex-wrap items-center justify-center gap-1">{choice("want")}{choice("listening")}</div>
    <p role="status" className={`mt-2 text-sm ${error ? "text-danger" : "text-muted"}`}>
      {error ?? (pending ? "Saving…" : status ? "In your queue. Tap again to remove it." : "Or save it for later.")}
    </p>
  </div>;
}
