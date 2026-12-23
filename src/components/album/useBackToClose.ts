import { useEffect, useRef } from "react";

const MARK = "scoreSheet";
const marked = (state: unknown) => (state as Record<string, unknown> | null)?.[MARK] === true;

/**
 * Makes the browser's Back close a sheet and stay on the page. An open sheet has its own
 * history entry (same address), which is taken away again when it closes another way.
 */
export function useBackToClose(open: boolean, close: () => void) {
  const latest = useRef({ open, close });
  /** Which entry we're on; "leaving" is between asking to go back and arriving. */
  const at = useRef<"page" | "sheet" | "leaving">("page");

  useEffect(() => {
    latest.current = { open, close };
    // Next.js rewrites the entry after a save, which can drop the mark.
    if (at.current === "sheet" && open && !marked(window.history.state)) window.history.replaceState({ [MARK]: true }, "");
  });

  useEffect(() => {
    const { pathname } = window.location;
    const leave = () => {
      at.current = "leaving";
      window.history.back();
    };
    const onPopState = (e: globalThis.PopStateEvent) => {
      const was = at.current;
      if (window.location.pathname !== pathname) {
        // Gone to another page: save, and leave the rest to Next.js.
        at.current = "page";
        latest.current.close();
        return;
      }
      if (was === "page" && !marked(e.state)) return;
      // Same page either way, so the router has nothing to restore. Hearing about it would
      // also make it drop the result of a save still on its way.
      e.stopImmediatePropagation();
      if (was === "page") return leave(); // Forward, onto a sheet that has closed.
      at.current = "page";
      if (was === "sheet") latest.current.close();
      else if (latest.current.open) return enter(); // Opened again in the meantime.
      window.setTimeout(() => {
        if (at.current === "page") window.history.scrollRestoration = "auto";
      });
    };
    window.addEventListener("popstate", onPopState, true);
    // Reloaded, or came back, while a sheet was open.
    if (at.current === "page" && marked(window.history.state)) leave();
    return () => window.removeEventListener("popstate", onPopState, true);
  }, []);

  function enter() {
    // Closing may move the page to another track, so going back mustn't move it again.
    window.history.scrollRestoration = "manual";
    window.history.pushState({ [MARK]: true }, "");
    window.history.scrollRestoration = "auto";
    at.current = "sheet";
  }

  useEffect(() => {
    if (open && at.current === "page") enter();
    else if (!open && at.current === "sheet") {
      at.current = "leaving";
      window.history.back();
    }
  }, [open]);
}
