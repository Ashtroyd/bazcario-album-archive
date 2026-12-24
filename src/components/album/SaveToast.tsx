import type { Toast } from "./types";

/** Bottom message for a failed save with Try Again (OK when there is nothing to retry), or for a change with Undo. */
export function SaveToast({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="rating-save-toast fixed right-4 left-4 z-50 mx-auto flex max-w-sm items-center gap-3 bg-ink py-2 pr-2 pl-4 text-paper shadow-[var(--shadow-float)] lg:right-6 lg:left-auto lg:w-96"
    >
      <p className="min-w-0 flex-1 py-1 text-sm">
        {toast.kind === "error" ? <><span className="font-semibold">{toast.trackName}:</span> {toast.message}</>
          : toast.kind === "saved" ? <>Saved {toast.score} for {toast.trackName}.</>
          : <>Cleared your score for {toast.trackName}.</>}
      </p>
      <button
        type="button"
        onClick={() => {
          // First, as an undo may answer with a message of its own.
          onDismiss();
          if (toast.kind === "error") toast.retry?.();
          else toast.undo();
        }}
        className="min-h-11 shrink-0 cursor-pointer rounded-full px-3 text-sm font-semibold underline underline-offset-4"
      >
        {toast.kind !== "error" ? "Undo" : toast.retry ? "Try Again" : "OK"}
      </button>
    </div>
  );
}
