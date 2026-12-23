import { useRef, type PointerEvent } from "react";

type Press<T> = { x: number; y: number; touch: boolean; across: boolean; from: T; shown: string };

/**
 * Follows a press on a score slider, so that swiping up to scroll, a cancelled touch or a
 * tap on a handle that stays put never changes the score. `current` is the value now, and
 * `restore` gets the one from before the press.
 */
export function useSliderPress<T>(current: T, restore: (from: T) => void) {
  const press = useRef<Press<T> | null>(null);
  /** This touch became a scroll: the slider's changes don't count until it's over. */
  const scrolling = useRef(false);

  function abandon() {
    if (!press.current) return;
    scrolling.current = true;
    restore(press.current.from);
    press.current = null;
  }

  return {
    isScrolling: () => scrolling.current,
    /** When a press ends normally: the value before it, and whether the handle moved. Null when it was a scroll. */
    release(e: PointerEvent<HTMLInputElement>) {
      const ended = press.current;
      press.current = null;
      return ended ? { from: ended.from, moved: e.currentTarget.value !== ended.shown } : null;
    },
    handlers: {
      onPointerDown(e: PointerEvent<HTMLInputElement>) {
        scrolling.current = false;
        press.current = { x: e.clientX, y: e.clientY, touch: e.pointerType === "touch", across: false, from: current, shown: e.currentTarget.value };
      },
      onPointerMove(e: PointerEvent<HTMLInputElement>) {
        const p = press.current;
        if (!p || !p.touch || p.across) return;
        const across = Math.abs(e.clientX - p.x);
        const down = Math.abs(e.clientY - p.y);
        if (down > 10 && down > across) abandon();
        else if (across > 10) p.across = true;
      },
      onPointerCancel: abandon,
      // Late changes from the same finger have arrived by then.
      onTouchEnd: () => void window.setTimeout(() => (scrolling.current = false), 100),
    },
  };
}
