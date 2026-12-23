import { useRef, type PointerEvent } from "react";

type Press<T> = {
  x: number;
  y: number;
  touch: boolean;
  /** A touch that began on the handle: it counts for nothing until it goes sideways. */
  onHandle: boolean;
  across: boolean;
  from: T;
  shown: string;
};

/** Whether a press landed on the handle: 40 by 26 on a 44 tall slider (`.slider` in globals.css), with a finger's width allowed. */
function hitsHandle(slider: HTMLInputElement, x: number): boolean {
  const box = slider.getBoundingClientRect();
  const min = Number(slider.min);
  const along = (Number(slider.value) - min) / (Number(slider.max) - min);
  const handle = (box.height * 40) / 44;
  const middle = box.left + handle / 2 + along * (box.width - handle);
  return Math.abs(x - middle) <= box.height / 2;
}

/**
 * Follows a press on a score slider, so that swiping up to scroll, a cancelled touch or a
 * tap on the handle, even off its middle, never changes the score. `current` is the value now, and
 * `restore` gets the one from before the press.
 */
export function useSliderPress<T>(current: T, restore: (from: T) => void) {
  const press = useRef<Press<T> | null>(null);
  /** This touch became a scroll, or only tapped the handle: the slider's changes don't count until it's over. */
  const ignoring = useRef(false);
  const timer = useRef(0);
  const held = (p: Press<T> | null) => p != null && p.onHandle && !p.across;

  function abandon() {
    if (!press.current) return;
    ignoring.current = true;
    restore(press.current.from);
    press.current = null;
  }

  return {
    /** True while the slider's changes don't count. */
    ignores: () => ignoring.current || held(press.current),
    /** When a press ends normally: the value before it, and whether the handle moved. Null when it was a scroll. */
    release(e: PointerEvent<HTMLInputElement>) {
      const ended = press.current;
      press.current = null;
      if (!ended) return null;
      // The browser can still send a change after this.
      if (held(ended)) {
        ignoring.current = true;
        return { from: ended.from, moved: false };
      }
      return { from: ended.from, moved: e.currentTarget.value !== ended.shown };
    },
    handlers: {
      onPointerDown(e: PointerEvent<HTMLInputElement>) {
        window.clearTimeout(timer.current);
        ignoring.current = false;
        const touch = e.pointerType === "touch";
        press.current = {
          x: e.clientX,
          y: e.clientY,
          touch,
          // A mouse already takes hold of the handle without moving it.
          onHandle: touch && hitsHandle(e.currentTarget, e.clientX),
          across: false,
          from: current,
          shown: e.currentTarget.value,
        };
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
      onTouchEnd() {
        timer.current = window.setTimeout(() => (ignoring.current = false), 100);
      },
    },
  };
}
