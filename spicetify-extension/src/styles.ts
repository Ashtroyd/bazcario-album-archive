import inter from "../../src/app/fonts/inter-latin.woff2";

/*! The Inter font in this file: Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter), SIL Open Font License 1.1, https://openfontlicense.org */

/** San Francisco on a Mac. Apple doesn't allow it to be sent anywhere else, so Inter there. */
const onMac = /Mac/.test(navigator.platform);
const FONT = onMac
  ? "-apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  : '"Album Archive Inter", system-ui, "Segoe UI", sans-serif';
const FONT_FACE = onMac
  ? ""
  : `@font-face { font-family: "Album Archive Inter"; src: url("${inter}") format("woff2"); font-weight: 100 900; }`;

/*
 * The site's dark theme (src/app/globals.css), at its computer sizes. Colours are fixed, not taken
 * from the Spicetify theme. Every rule starts with .baa-drawer or .baa-panel so that Spotify's own
 * styles for buttons, fields and text don't win.
 */
const PANEL_STYLES = `
.baa-drawer,
.baa-panel {
  --baa-page: #121214;
  --baa-surface: #1f1f22;
  --baa-grey: rgb(120 120 128 / .24);
  --baa-grey-hover: rgb(120 120 128 / .36);
  --baa-raised: #636366;
  --baa-ink: #fff;
  --baa-muted: #a1a1a8;
  --baa-line: rgb(84 84 88 / .65);
  --baa-accent: #ff5c21;
  --baa-accent-ink: #ff6e3a;
  --baa-button: #d44200;
  --baa-button-hover: #bd3b00;
  --baa-switch-on: #28a745;
  --baa-danger: #ff6a6e;
  box-sizing: border-box;
  color: var(--baa-ink);
  background: var(--baa-page);
  color-scheme: dark;
  font: 400 14px/1.4 ${FONT};
  letter-spacing: normal;
  word-spacing: normal;
  text-transform: none;
  -webkit-font-smoothing: antialiased;
}

.baa-drawer {
  position: fixed;
  z-index: 10000;
  top: 64px;
  right: 8px;
  bottom: 98px;
  width: min(380px, calc(100vw - 32px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  box-shadow: 0 0 0 .5px rgb(255 255 255 / .14), 0 12px 40px rgb(0 0 0 / .5);
}
.baa-drawer .baa-drawer-header {
  flex: none;
  min-height: 52px;
  padding: 0 12px 0 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 15px;
  font-weight: 700;
}
.baa-drawer .baa-drawer-header button {
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--baa-ink);
  background: var(--baa-grey);
  cursor: pointer;
}
.baa-drawer .baa-drawer-header button:hover { background: var(--baa-grey-hover); }

/* A slim scrollbar with no arrows. Its gutter is part of the panel's side space, on both sides. */
.baa-drawer .baa-drawer-scroll {
  flex: 1;
  min-height: 0;
  overflow: hidden auto;
  overscroll-behavior: contain;
  scrollbar-width: auto;
  scrollbar-color: auto;
  scrollbar-gutter: stable;
}
.baa-drawer .baa-drawer-scroll::-webkit-scrollbar { width: 10px; background: transparent; }
.baa-drawer .baa-drawer-scroll::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
.baa-drawer .baa-drawer-scroll::-webkit-scrollbar-track { background: transparent; }
.baa-drawer .baa-drawer-scroll::-webkit-scrollbar-thumb {
  min-height: 40px;
  border: 3px solid transparent;
  border-radius: 999px;
  background: rgb(142 142 147 / .55) content-box;
}
.baa-drawer .baa-drawer-scroll::-webkit-scrollbar-thumb:hover { background-color: rgb(142 142 147 / .85); }
.baa-drawer .baa-panel { padding-right: 6px; }

.baa-panel { min-height: 100%; padding: 4px 16px 20px; }
.baa-panel *,
.baa-panel *::before,
.baa-panel *::after { box-sizing: border-box; }
.baa-panel :is(h2, p, span, strong, label, a, button, input, textarea) {
  margin: 0;
  font-family: inherit;
  letter-spacing: inherit;
  text-transform: none;
}
.baa-panel .baa-icon,
.baa-drawer .baa-icon { display: block; flex: none; }
.baa-panel :is(button, a, input):focus-visible,
.baa-drawer .baa-drawer-header button:focus-visible { outline: 3px solid var(--baa-accent); outline-offset: 2px; }

/* Pick one of two or four */
.baa-panel .baa-segments {
  display: flex;
  height: 34px;
  padding: 3px;
  border-radius: 999px;
  background: var(--baa-grey);
}
.baa-panel .baa-segments button {
  flex: 1 1 auto;
  min-width: 0;
  padding: 0 6px;
  border: 0;
  border-radius: 999px;
  color: var(--baa-ink);
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.baa-panel .baa-mode button { flex-basis: 0; }
.baa-panel .baa-segments button:is([aria-pressed="true"], [aria-selected="true"]) {
  background: var(--baa-raised);
  font-weight: 600;
  box-shadow: 0 1px 5px rgb(0 0 0 / .16);
}
.baa-panel .baa-segments button:focus-visible { outline-offset: -3px; }

/* What is being scored */
.baa-panel .baa-subject { margin-top: 16px; text-align: center; }
.baa-panel .baa-cover {
  display: block;
  width: min(168px, 60%);
  aspect-ratio: 1;
  margin: 0 auto 14px;
  border-radius: 8px;
  object-fit: cover;
  box-shadow: 0 8px 28px rgb(0 0 0 / .5);
}
.baa-panel .baa-title {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  color: var(--baa-ink);
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -.012em;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.baa-panel .baa-artist { margin-top: 3px; color: var(--baa-accent-ink); font-size: 15px; line-height: 20px; }
.baa-panel .baa-detail { margin-top: 1px; overflow: hidden; color: var(--baa-muted); font-size: 13px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }

/* The score */
.baa-panel .baa-score-row { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
.baa-panel .baa-step {
  flex: none;
  width: 40px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--baa-ink);
  background: var(--baa-grey);
  cursor: pointer;
}
.baa-panel .baa-step:hover { background: var(--baa-grey-hover); }
.baa-panel .baa-step:active { transform: scale(.96); }
.baa-panel .baa-step[aria-disabled="true"] { opacity: .4; background: var(--baa-grey); transform: none; cursor: default; }
.baa-panel .baa-score {
  flex: 1;
  min-width: 0;
  height: 68px;
  padding: 0;
  border: 0;
  border-radius: 12px;
  outline: 0;
  color: var(--baa-ink);
  background: transparent;
  caret-color: var(--baa-accent);
  font-size: 64px;
  font-weight: 700;
  line-height: 68px;
  letter-spacing: -.02em;
  font-variant-numeric: tabular-nums;
  text-align: center;
  appearance: textfield;
}
.baa-panel .baa-score[data-long] { font-size: 54px; }
.baa-panel .baa-score::placeholder { color: var(--baa-muted); opacity: 1; }
.baa-panel .baa-score::-webkit-inner-spin-button,
.baa-panel .baa-score::-webkit-outer-spin-button { display: none; margin: 0; -webkit-appearance: none; }
.baa-panel .baa-score:hover { background: rgb(120 120 128 / .12); }
.baa-panel .baa-score:focus,
.baa-panel .baa-score:focus-visible { outline: 0; background: var(--baa-grey); }
.baa-panel .baa-status { height: 18px; color: var(--baa-muted); font-size: 13px; line-height: 18px; text-align: center; }
.baa-panel .baa-slider {
  display: block;
  width: 100%;
  height: 34px;
  padding: 0;
  border: 0;
  appearance: none;
  background: linear-gradient(to right, var(--baa-accent) var(--baa-fill), var(--baa-grey) var(--baa-fill)) center / 100% 6px no-repeat;
  cursor: pointer;
}
.baa-panel .baa-slider::-webkit-slider-runnable-track { height: 24px; margin: 0; border: 0; background: transparent; }
.baa-panel .baa-slider::-webkit-slider-thumb {
  width: 36px;
  height: 24px;
  margin: 0;
  border: 0;
  border-radius: 999px;
  appearance: none;
  background: #fff;
  box-shadow: 0 0 0 .5px rgb(0 0 0 / .1), 0 3px 10px rgb(0 0 0 / .22);
}
.baa-panel .baa-slider:focus-visible { outline: 0; }
.baa-panel .baa-slider:focus-visible::-webkit-slider-thumb { outline: 3px solid var(--baa-accent); outline-offset: 2px; }
.baa-panel .baa-ticks { display: flex; justify-content: space-between; padding: 0 4px; color: var(--baa-muted); font-size: 13px; line-height: 18px; font-variant-numeric: tabular-nums; }

/* Grouped rows, as in Settings */
.baa-panel .baa-group { margin-top: 16px; overflow: hidden; border-radius: 12px; background: var(--baa-surface); }
.baa-panel .baa-row { position: relative; display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 4px 14px; color: var(--baa-ink); font-size: 14px; font-weight: 400; }
.baa-panel .baa-block { position: relative; display: block; padding: 11px 14px 12px; }
.baa-panel .baa-group > * + :is(.baa-row, .baa-block)::before { content: ""; position: absolute; top: 0; right: 0; left: 14px; border-top: .5px solid var(--baa-line); }
.baa-panel .baa-row-label { flex: none; color: var(--baa-ink); font-size: 14px; font-weight: 400; }
.baa-panel .baa-row-grow { flex: 1; min-width: 0; }
.baa-panel .baa-block > .baa-row-label { display: block; margin-bottom: 9px; }
.baa-panel .baa-block .baa-segments { margin: 0 -4px; }
.baa-panel .baa-average { font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; }
.baa-panel .baa-row-link { text-decoration: none; }
.baa-panel .baa-row-link:hover { color: var(--baa-ink); background: var(--baa-grey); text-decoration: none; }
.baa-panel .baa-row-link .baa-icon { color: var(--baa-muted); }
.baa-panel .baa-row-link:focus-visible { outline-offset: -3px; border-radius: 12px; }
.baa-panel .baa-row-foot { padding: 0 14px 12px; color: var(--baa-muted); font-size: 13px; line-height: 18px; }
.baa-panel .baa-note,
.baa-panel .baa-field { border: 0; border-radius: 0; outline: 0; box-shadow: none; color: var(--baa-ink); background: transparent; caret-color: var(--baa-accent); font-size: 14px; font-weight: 400; line-height: 20px; }
.baa-panel :is(.baa-note, .baa-field)::placeholder { color: var(--baa-muted); opacity: 1; }
.baa-panel .baa-note { display: block; width: 100%; min-height: 40px; max-height: 200px; margin-top: -5px; padding: 0; resize: none; field-sizing: content; }
.baa-panel .baa-field { flex: 1; min-width: 0; height: 36px; padding: 0; }
.baa-panel .baa-row:has(.baa-field) .baa-row-label { width: 52px; }
.baa-panel :is(.baa-row, .baa-block):has(:is(.baa-note, .baa-field):focus) { background: var(--baa-grey); }
.baa-panel :is(.baa-note, .baa-field):focus-visible { outline: 0; }

/* Whose archive it saves to */
.baa-panel .baa-account .baa-row:first-child { min-height: 56px; }
.baa-panel .baa-avatar { position: relative; flex: none; width: 34px; height: 34px; overflow: hidden; border-radius: 50%; display: grid; place-items: center; background: var(--baa-raised); font-size: 13px; font-weight: 600; }
.baa-panel .baa-avatar img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.baa-panel .baa-account-name { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.baa-panel .baa-account-name span { color: var(--baa-muted); font-size: 13px; line-height: 17px; }
.baa-panel .baa-account-name strong { overflow: hidden; font-size: 14px; font-weight: 600; line-height: 19px; text-overflow: ellipsis; white-space: nowrap; }
.baa-panel .baa-text-button { flex: none; min-height: 32px; margin-right: -8px; padding: 0 8px; border: 0; border-radius: 999px; color: var(--baa-accent-ink); background: transparent; font-size: 14px; font-weight: 400; cursor: pointer; }
.baa-panel .baa-text-button:hover { background: var(--baa-grey); }
.baa-panel .baa-switch { position: relative; flex: none; width: 54px; height: 24px; margin: 0; padding: 0; border: 0; border-radius: 999px; appearance: none; background: rgb(142 142 147 / .6); cursor: pointer; }
.baa-panel .baa-switch::before { display: none; }
.baa-panel .baa-switch::after { content: ""; position: absolute; top: 2px; left: 2px; width: 32px; height: 20px; border-radius: 999px; background: #fff; box-shadow: 0 2px 6px rgb(0 0 0 / .2); }
.baa-panel .baa-switch:checked { background: var(--baa-switch-on); }
.baa-panel .baa-switch:checked::after { transform: translateX(18px); }
.baa-panel .baa-switch:disabled { opacity: .5; }

/* Buttons and messages */
.baa-panel .baa-buttons { display: flex; gap: 8px; margin-top: 16px; }
.baa-panel .baa-button { flex: 1; min-height: 40px; padding: 0 16px; border: 0; border-radius: 999px; color: #fff; background: var(--baa-button); font-size: 14px; font-weight: 600; cursor: pointer; }
.baa-panel .baa-button:hover { background: var(--baa-button-hover); }
.baa-panel .baa-button-grey { background: var(--baa-grey); }
.baa-panel .baa-button-grey:hover { background: var(--baa-grey-hover); }
.baa-panel .baa-button:disabled { color: var(--baa-muted); background: var(--baa-grey); cursor: default; }
.baa-panel .baa-link { display: block; width: fit-content; margin: 8px auto 0; padding: 8px 12px; border-radius: 999px; color: var(--baa-accent-ink); font-size: 14px; text-decoration: none; }
.baa-panel .baa-link:hover { background: var(--baa-grey); text-decoration: none; }
.baa-panel .baa-message { padding: 56px 12px 28px; text-align: center; }
.baa-panel .baa-message-icon { width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 50%; display: grid; place-items: center; color: var(--baa-muted); background: var(--baa-grey); }
.baa-panel .baa-message p,
.baa-panel .baa-explain { max-width: 290px; margin: 8px auto 0; color: var(--baa-muted); font-size: 14px; line-height: 20px; text-align: center; text-wrap: pretty; overflow-wrap: anywhere; }
.baa-panel .baa-explain { margin-top: 14px; }
.baa-panel .baa-error { margin-top: 12px; color: var(--baa-danger); font-size: 13px; line-height: 18px; text-align: center; }
.baa-panel .baa-group .baa-error { margin-top: 0; text-align: left; }

@media (prefers-reduced-motion: no-preference) {
  .baa-panel :is(button, .baa-switch, .baa-score, .baa-row-link),
  .baa-drawer .baa-drawer-header button { transition: background-color .15s, color .15s, transform .15s; }
  .baa-panel .baa-switch::after { transition: transform .2s ease; }
}
@media (prefers-contrast: more) {
  .baa-drawer,
  .baa-panel { --baa-muted: #ebebf0; --baa-line: rgb(142 142 147 / .8); }
}
`;

export function addStyles() {
  if (document.getElementById("album-archive-extension-styles")) return;
  const style = document.createElement("style");
  style.id = "album-archive-extension-styles";
  style.textContent = FONT_FACE + PANEL_STYLES;
  document.head.appendChild(style);
}
