"use client";

import { useSyncExternalStore } from "react";
import { startTour } from "@/lib/tour-bus";

/** Shared with the root layout's first-paint script and `ThemeToggle`. */
const THEME_KEY = "bazcario:theme";
const CHOICES = [
  { value: "auto", label: "Automatic" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
] as const;
type Choice = (typeof CHOICES)[number]["value"];

function saved(): Choice {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "auto";
  } catch {
    return "auto";
  }
}

/** The account menu's switch changes the page's attribute, so watching that keeps this in step. */
function subscribe(notify: () => void) {
  const watcher = new MutationObserver(notify);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("storage", notify);
  window.addEventListener(THEME_KEY, notify);
  return () => {
    watcher.disconnect();
    window.removeEventListener("storage", notify);
    window.removeEventListener(THEME_KEY, notify);
  };
}

export function ThemeChoice() {
  const choice = useSyncExternalStore<Choice | null>(subscribe, saved, () => null);

  function choose(next: Choice) {
    try {
      if (next === "auto") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage may be off; the page still changes until it's reloaded.
    }
    const theme = next === "auto" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : next;
    document.documentElement.setAttribute("data-theme", theme);
    window.dispatchEvent(new Event(THEME_KEY));
  }

  return (
    <div className="flex items-center justify-between gap-x-3 gap-y-2 rounded-card bg-surface py-1 pr-2 pl-4 max-[359px]:flex-col max-[359px]:items-stretch max-[359px]:p-3">
      <h3 id="appearance" className="text-base text-ink dense:text-sm">Appearance</h3>
      <div role="group" aria-labelledby="appearance" className="segmented">
        {CHOICES.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={choice === value} onClick={() => choose(value)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

export function TourButton() {
  return <button type="button" onClick={() => startTour()} className="form-action">Take a Tour</button>;
}
