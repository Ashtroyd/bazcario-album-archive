"use client";

import { useState, useTransition } from "react";
import { deleteListen, logListen } from "@/app/actions/listens";
import { ScoreSparkline } from "@/components/ScoreSparkline";
import { ScoreBadge } from "@/components/ScoreBadge";
import { scoreHistory } from "@/lib/diary";
import { formatDate } from "@/lib/utils";

export type ListenRow = {
  id: string;
  listened_on: string;
  relisten: boolean;
  note: string | null;
  score: number | null;
  created_at: string;
};

function localToday(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Album-page panel: log a listen (date, relisten, note) and see past ones. */
export function ListenLog({ albumId, listens }: { albumId: string; listens: ListenRow[] }) {
  const [date, setDate] = useState(localToday);
  const [relisten, setRelisten] = useState(listens.length > 0);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const history = scoreHistory(listens);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await logListen({ albumId, listenedOn: date, relisten, note: note || null });
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      setNote("");
      setRelisten(true);
      setMessage("Logged");
    });
  }

  function remove(id: string) {
    setMessage(null);
    startTransition(async () => {
      const result = await deleteListen(id);
      setMessage(result.ok ? "Removed" : result.error);
    });
  }

  return (
    <div className="card space-y-4">
      <form onSubmit={submit} className="space-y-3" aria-label="Log a listen">
        <div className="grid max-w-sm grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
          <label className="block min-w-0">
            <span className="label">Date</span>
            <input
              type="date"
              value={date}
              max={localToday()}
              onChange={(e) => setDate(e.target.value)}
              required
              className="input"
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-body">
            <input type="checkbox" checked={relisten} onChange={(e) => setRelisten(e.target.checked)} />
            Relisten
          </label>
        </div>
        <label className="block">
          <span className="label">Note (optional)</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="Where were you, what stood out…"
            className="input"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={pending} className="btn btn-primary">
            {pending ? "Saving…" : "Log listen"}
          </button>
          <span role="status" aria-live="polite" className={`text-xs ${message && message !== "Logged" && message !== "Removed" ? "text-danger" : "text-muted"}`}>
            {message ?? "Your current score is saved with each listen."}
          </span>
        </div>
      </form>

      {history.length >= 2 ? (
        <div className="flex items-center gap-3 border-t border-line pt-3">
          <ScoreSparkline scores={history.map((h) => h.score)} />
          <p className="text-xs text-muted">
            Score across listens: <ScoreBadge score={history[0].score} /> → <ScoreBadge score={history.at(-1)!.score} />
          </p>
        </div>
      ) : null}

      {listens.length > 0 ? (
        <ul className="space-y-2 border-t border-line pt-3">
          {listens.map((listen) => (
            <li key={listen.id} className="flex items-start gap-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="text-body">
                  <span className="font-medium text-ink">{formatDate(listen.listened_on)}</span>
                  {listen.relisten ? <span className="ml-2 chip text-[11px]">Relisten</span> : null}
                  {listen.score != null ? (
                    <span className="ml-2 text-xs">
                      <ScoreBadge score={listen.score} />
                    </span>
                  ) : null}
                </p>
                {listen.note ? <p className="mt-0.5 text-xs whitespace-pre-line text-muted">{listen.note}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => remove(listen.id)}
                disabled={pending}
                aria-label={`Remove listen on ${formatDate(listen.listened_on)}`}
                className="btn btn-ghost min-h-9 px-2 py-1 text-xs text-muted"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
