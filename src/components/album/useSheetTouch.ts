import { useEffect, useRef, type PointerEvent, type RefObject } from "react";

/** Pulling the top of a sheet down closes it, on phones. Spread the result on the sheet's head. */
export function usePullToClose(sheet: RefObject<HTMLElement | null>, close: () => void) {
  const from = useRef<number | null>(null);

  function end(e: PointerEvent) {
    if (from.current == null) return;
    const far = e.type === "pointerup" && e.clientY - from.current > 90;
    from.current = null;
    sheet.current?.style.removeProperty("transition");
    sheet.current?.style.removeProperty("translate");
    if (far) close();
  }
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if ((e.target as HTMLElement).closest("button") || !window.matchMedia("(max-width: 1023px)").matches) return;
      from.current = e.clientY;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent) {
      if (from.current == null) return;
      sheet.current?.style.setProperty("transition", "none");
      sheet.current?.style.setProperty("translate", `0 ${Math.max(0, e.clientY - from.current)}px`);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

/** Safari lays its keyboard over the page, so while typing the sheet fits the part still showing. */
export function useAboveKeyboard(sheet: RefObject<HTMLElement | null>, typing: boolean) {
  useEffect(() => {
    const view = window.visualViewport;
    const el = sheet.current;
    if (!typing || !view || !el) return;
    const clear = () => ["top", "bottom", "max-height"].forEach((side) => el.style.removeProperty(side));
    const fit = () => {
      const whole = el.parentElement!.clientHeight;
      // Zoomed in, or no keyboard (a computer, or one already making room).
      if (view.scale > 1.01 || whole - view.height < 100) return clear();
      el.style.setProperty("max-height", `${view.height - 20}px`);
      if (window.matchMedia("(min-width: 64rem)").matches) el.style.setProperty("top", `${view.offsetTop + view.height / 2}px`);
      else el.style.setProperty("bottom", `${Math.max(0, whole - view.offsetTop - view.height) + 8}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
      clear();
    };
  }, [sheet, typing]);
}
