---
name: reviewing-ui-design
description: Checklist for reviewing archive UI changes against the design tokens, layout, accessibility, state and motion rules, reporting file:line findings. Use when writing or reviewing components, pages or styles, when asked to "review the design", "polish", "check the UI" or "make it look better", and before finishing any UI change.
paths:
  - "src/components/**"
  - "src/app/**/*.tsx"
  - "src/app/globals.css"
---

# Reviewing archive UI

Tokens and reusable classes are listed in `archive-feature` → "UI vocabulary".
Don't restate them; check against them.

## How to review

1. List the changed UI files (`git diff --name-only main -- src`).
2. Read each one and walk the rules below. Note every miss.
3. Preview it (`previewing-ui` skill) and check the screenshots against the
   same rules — some only show visually (overflow, hierarchy, truncation). For a
   whole page, use `previewing-full-pages`; it has a realistic library.
4. Report findings as `path:line — rule — fix`, most serious first, then fix
   them. "No findings" is fine when true; say which rules you checked.

## Rules

**Tokens**
- Colours only from tokens (`text-muted`, `bg-surface`, `border-line`, …). No raw
  hex, `text-[#…]`, `bg-gray-*` or `text-black/white` (except on photos/covers).
- Text that must be read is `ink`, `body` or `muted` on `paper`/`surface`/`ivory`
  (all ≥ 4.5:1). `sage`, `star` and `accent` are for marks, fills and icons; small
  text in those colours uses `text-sage-ink` / `text-star-ink` / `text-accent-ink`
  (scores already do, through `scoreColor`). Plain `text-accent` (~3.7:1) is
  only for `font-medium`+ links and labels, never body copy.
- Use existing classes (`card`, `surface-panel`, `btn …`, `input`, `chip`,
  `eyebrow`) before inventing a new combination. A third copy of the same class
  string means it should become a component.
- Spacing on the 4 px Tailwind scale; no `p-[13px]`-style values unless matching
  an existing one. Text sizes from the Tailwind scale or the existing
  `text-[11px]`/`text-[13px]`.
- Rounded by the scale in `designing-archive-pages`: `rounded-thumb`, `rounded-cover`, `rounded-field`,
  `rounded-menu`, `rounded-card`, `rounded-hero`, `rounded-sheet`; capsules for buttons. No other radii.
- Nothing readable under 11px. Text on an accent fill is `text-on-accent`, not white.
- Album pages stay neutral grey; no pastel fills with dark text, no capsule text fields.
- Glass only on floating controls (tab bar, toolbar buttons, menus), never on content.

**Layout**
- Works at 320, 390 and 1280 px: no sideways scroll, nothing clipped. The body
  clips overflow, so a cut-off page does **not** scroll; use the preview scripts,
  not `scrollWidth`. The usual cause is a `grid` with no
  base `grid-cols-1`, or an `fr` column without `minmax(0,…)`: one long title
  then widens the whole page.
- The page's main content starts on the first phone screen. No explainer cards,
  status cards or repeated facts above it.
- Repeated rows (tracks, albums) are one line each, with controls opening on tap.
- Flex/grid children holding user text get `min-w-0` plus `truncate` or
  `line-clamp-*`. Test with a 120-character album title.
- Scores, counts and ranks use `tabular-nums` so columns don't jitter.
- Covers have fixed dimensions (`<CoverImage>` with `sizes`) — no layout shift.
- Sticky headers/bars never hide the focused element (`scroll-padding`/`scroll-mt-*`).

**Covers and score data**
- Text over a cover colour reaches 4.5:1 at its **lightest** point in both themes.
  Never fade a hero to transparent behind text: white text then sits on the page.
- Nothing is laid over cover art in new designs; put scores beside or below it.
- Part-rated albums say so wherever they appear, and don't rank against finished
  ones in charts, stats, recaps or "best of" lists.
- A friend's score is not shown above the input for a track you haven't scored.

**Interaction and accessibility**
- Tap targets ≥ 24 px everywhere, ≥ 44 px for frequent phone actions (score
  entry, list rows, nav). Grow the hit area with padding, not the icon.
- Icon-only buttons have `aria-label`; decorative icons `aria-hidden`.
- Links navigate (`<Link>`), buttons act. No `onClick` on `div`/`span`.
- Visible focus: never `outline-none` without a `focus-visible:` replacement.
- Colour is never the only signal: score tiers also show the tier word or number.
- Drag-to-reorder also has Move up / Move down buttons (WCAG 2.5.7).
- Forms: every input has a `<label>`; errors show inline next to the field;
  submit stays enabled until the request starts; pending buttons keep their label.
- Toasts and async results announce through `aria-live="polite"`.

**States**
- Every list and data view has empty, loading and error states. Empty states say
  what to do next and link to it — no dead ends.
- Skeletons match the final layout's size.
- Destructive actions confirm or offer Undo.

**Motion**
- Animate `transform`/`opacity` only; never `transition-all`.
- Every animation has a `motion-reduce:` fallback.

**Copy**
- Sentence case. `…` not `...`. Dates/numbers through `Intl` helpers.
- Button labels say what happens ("Save rating", not "Submit").

**Performance**
- Don't make a component `"use client"` just for one handler — split the
  interactive part out.
- Above-the-fold hero cover: `preload` (not `priority`). Everything else lazy.
- Lists that can exceed ~50 rows paginate or virtualise.
