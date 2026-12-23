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
    <div className="card">
      <h3 id="appearance" className="mb-2">Appearance</h3>
      <div role="group" aria-labelledby="appearance" className="segmented">
        {CHOICES.map(({ value, label }) => (
          <button key={value} type="button" aria-pressed={choice === value} onClick={() => choose(value)}>{label}</button>
        ))}
      </div>
    </div>
  );
}

export function TourButton() {
  return <button type="button" onClick={() => startTour()} className="list-row text-accent-ink">Take a Tour</button>;
}
