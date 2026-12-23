import type { Toast } from "./types";

/** Bottom message for a failed save, or a cleared score with Undo. */
export function SaveToast({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="rating-save-toast fixed right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] left-4 z-50 flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-paper sm:right-6 sm:bottom-6 sm:left-auto sm:w-96"
    >
      <p className="min-w-0 flex-1 text-sm">
        {toast.kind === "error" ? (
          <>
            <span className="font-semibold">{toast.trackName}:</span> {toast.message}
          </>
        ) : (
          <>Cleared your score for {toast.trackName}.</>
        )}
      </p>
      {toast.kind === "cleared" ? (
        <button
          type="button"
          onClick={() => {
            onDismiss();
            toast.undo();
          }}
          className="min-h-11 shrink-0 px-2 text-sm font-semibold underline underline-offset-4"
        >
          Undo
        </button>
      ) : null}
    </div>
  );
}
