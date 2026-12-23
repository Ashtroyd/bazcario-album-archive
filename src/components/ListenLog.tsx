"use client";

import { useRef, useState, useTransition } from "react";
import { deleteListen, logListen } from "@/app/actions/listens";
import { IconTrash } from "@/components/icons";
import { ScoreSparkline } from "@/components/ScoreSparkline";
import { ScoreBadge } from "@/components/ScoreBadge";
import { scoreHistory } from "@/lib/diary";
import { lostConnection } from "@/lib/lostConnection";
import { cn, formatDate } from "@/lib/utils";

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
  const log = useRef<HTMLButtonElement>(null);
  const history = scoreHistory(listens);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setMessage(null);
    startTransition(async () => {
      const result = await logListen({ albumId, listenedOn: date, relisten, note: note || null }).catch(lostConnection("Your listen wasn’t logged."));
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
    if (pending) return;
    setMessage(null);
    startTransition(async () => {
      const result = await deleteListen(id).catch(lostConnection("That listen wasn’t removed."));
      // Its row is about to go, and the button with it.
      if (result.ok) log.current?.focus({ preventScroll: true });
      setMessage(result.ok ? "Removed" : result.error);
    });
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} aria-label="Log a listen">
        <div className="list-group">
          <label className="form-row">
            <span className="form-label">Date</span>
            <input
              type="date"
              value={date}
              max={localToday()}
              onChange={(e) => setDate(e.target.value)}
              required
              className="form-date"
            />
          </label>
          <label className="form-row cursor-pointer">
            <span className="flex-1">Relisten</span>
            <input type="checkbox" role="switch" checked={relisten} onChange={(e) => setRelisten(e.target.checked)} className="switch" />
          </label>
          <div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={1000}
              placeholder="Note"
              aria-label="Note (optional)"
              className="form-area"
            />
          </div>
          {/* Not `disabled`, which would drop the focus. */}
          <button ref={log} type="submit" aria-disabled={pending} className="form-action">
            {pending ? "Saving…" : "Log a Listen"}
          </button>
        </div>
        <p role="status" className={cn("form-foot", message && message !== "Logged" && message !== "Removed" && "text-danger")}>
          {message ?? "Your current score is saved with each listen."}
        </p>
      </form>

      {listens.length > 0 ? (
        <ul className="list-group">
          {history.length >= 2 ? (
            <li className="flex min-h-13 items-center gap-3 px-4 py-2">
              <ScoreSparkline scores={history.map((h) => h.score)} />
              <p className="text-sm text-muted">
                Score across listens: <ScoreBadge score={history[0].score} /> to <ScoreBadge score={history.at(-1)!.score} />
              </p>
            </li>
          ) : null}
          {listens.map((listen) => (
            <li key={listen.id} className="flex min-h-13 items-center gap-3 py-1.5 pr-1.5 pl-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-baseline gap-x-2 text-base text-ink dense:text-sm">
                  <span className="font-medium">{formatDate(listen.listened_on)}</span>
                  {listen.relisten ? <span className="text-xs text-muted">Relisten</span> : null}
                  {listen.score != null ? <ScoreBadge score={listen.score} /> : null}
                </p>
                {listen.note ? <p className="text-sm break-words whitespace-pre-line text-muted">{listen.note}</p> : null}
              </div>
              <button
                type="button"
                onClick={() => remove(listen.id)}
                aria-disabled={pending}
                aria-label={`Remove listen on ${formatDate(listen.listened_on)}`}
                title="Remove"
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-ivory hover:text-danger aria-disabled:opacity-50"
              >
                <IconTrash size={18} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
