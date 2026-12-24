---
name: building-archive-ui
description: Front-end engineering for the album archive - server and client boundaries, optimistic saving, touch and keyboard behaviour, track bars, share pictures, transitions and speed in Next.js 16 and React 19. Use when building or changing pages and components in src/app or src/components.
---

# Building archive UI

Start from `archive-feature` (where files go, tokens, page checklist). This covers how
to build them well. Read the matching guide under `node_modules/next/dist/docs/app/`
before using a Next.js API that isn't already used in `src/`.

## Server first

- Pages are server components that load data and pass plain props down. A client
  component starts at the smallest part that needs state or events.
- Load independent queries with `Promise.all`. A chain of awaits is the main reason a
  page here feels slow.
- Pass only the fields the component shows. A client component's props reach the
  browser, so **a hidden friend score must not be in the props at all**. Hiding it in the
  markup still leaks it. Send `friends: null` (see `BarTrack` in `BarReadout.tsx`).
- Derive during render. An effect that copies props into state is a bug waiting; use
  effects only for the outside world (listeners, timers, storage).

## Saving

Follow `src/components/album/useTrackScores.ts` and `SaveToast.tsx`:

- Show the new value at once, save behind it, and put the old one back with a message if
  the action returns `{ ok: false }`.
- Quick repeated taps must end on the last value. Test three fast taps on a slow
  connection.
- Destructive actions offer Undo, or confirm when undo is impossible.
- Keep the button's label while pending, and announce results with `aria-live="polite"`.

## Touch, mouse and keyboard

- Everything that hovers needs a tap and a keyboard way. `BarReadout` is the model:
  point with a mouse, press and slide on a phone, same facts in the track list.
- `touch-pan-y` on horizontal drags, so the page still scrolls.
- Fields are at least 16 px on phones (already global), or iOS zooms in.
- Overlays: focus moves in, Escape closes, focus returns to the opener, and the page
  behind doesn't scroll. Prefer the native `<dialog>` or an existing sheet.
- Fixed bars allow for `env(safe-area-inset-bottom)`. See `applying-apple-guidelines` for tap sizes,
  sheets, glass and what makes those insets work.

## The archive's own parts

- **Track bars**: `TrackBars` for the library, `BarReadout` around any interactive row.
  Set `--hue` and `--tint` from `coverTint`; `.track-bars` does the rest. Unscored
  tracks still take up their slot, so the album keeps its shape.
- **Scores**: `ScoreBadge`, `formatScore`, `scoreColor`. Numbers use `tabular-nums`.
- **Covers**: `CoverImage` with `sizes`. Never a bare `<img>`.
- **Share pictures**: `RecapShareCard` draws on a canvas through `recap-card.ts`. Wait for
  covers and fonts before drawing, and handle a cover that fails to load. The album card
  is a server route (`album/[id]/card/route.tsx`).
- **Dates**: recap months are UTC. A date built from local time can land in the wrong
  month; use the helpers in `recap-month.ts` and `yearRecap.ts`.

## Transitions

`CoverFlight` (in the app layout) moves an album's cover between a page and the album page,
both ways. New pages get it for free: put a `CoverImage` inside the link to `/album/[id]`, or
in the same `<li>`. It finds covers by `data-cover`, so a person's photo in the row is ignored,
and it ends at `.sleeve-cover`, which the album page and its loading outline share.

It isn't React's `<ViewTransition>`, which skips Back and needs the next page ready at once.
For another kind of transition, read `node_modules/next/dist/docs/app/guides/view-transitions.md`
first. Nothing moves under reduced motion. Check that it doesn't fight `animate-page-in` in
`src/app/(app)/template.tsx`, and that going back and opening quickly twice both work.

## Speed

- No new dependency without checking what the platform already does. Then run
  `checking-performance-budget`.
- The main cover uses `preload`; everything lower is lazy.
- Long lists (over about 50) paginate or show more on demand.

## Before handing over

1. `npx tsc --noEmit && npm run lint && npm test`.
2. Preview with `previewing-ui` or `previewing-full-pages` at 320, 390 and 1280, light
   and dark, and open the pictures.
3. Use it by keyboard only, once.
4. Hand over: files changed, what you previewed, states you couldn't produce, and
   anything in the spec you did differently and why.
