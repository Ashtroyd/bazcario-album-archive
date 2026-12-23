---
name: applying-apple-guidelines
description: Apple's Human Interface Guidelines translated for the album archive as a web app on iPhone, iPad and Mac - touch, type sizes, navigation, sheets, materials, motion and accessibility. Use when designing, building or testing how the site looks and feels on Apple devices, or making it feel more native.
---

# Applying Apple's guidelines

The guidelines are written for native apps. This is what carries over to a website opened in
Safari or saved to the Home Screen. Checked against Apple's pages on 23 December 2026.

**Order of authority**: the owner's rules (`designing-archive-pages`), then accessibility, then
Apple. The owner is open to a more native Apple look, but until they pick a direction, square
corners, Archivo headings, a neutral page and colour from covers all stay. *Behaving* natively
never conflicts with them, so do that now. *Looking* more native (rounded corners, system font,
glass) is a proposal to show the owner, not a change to slip in.

## Read the source when it matters

Apple's pages need JavaScript, but each has a plain version: add `.md` to the address.

`https://developer.apple.com/design/human-interface-guidelines/<topic>.md`

Useful topics: `design-principles`, `designing-for-ios`, `designing-for-iphone-duo`, `layout`,
`typography`, `color`, `dark-mode`, `materials`, `motion`, `accessibility`, `gestures`,
`buttons`, `tab-bars`, `toolbars`, `sheets`, `search-fields`, `charts`. Each ends in a change
log. Read the live page before quoting a rule that isn't here, or for a redesign.

## Touch

- Tap area **44 × 44 pt** for every control; 28 × 28 is Apple's floor. In CSS a point is a
  pixel. Grow the padding, not the icon.
- Leave about 12 px around controls with a visible edge and 24 px around those without.
- Every custom button needs a visible pressed state.
- The middle and bottom of the screen are easiest to reach. Put frequent actions there.
- Never make a gesture the only way. Swipe and slide are shortcuts beside a button.
- Leave the edge swipe alone: it means Back. Horizontal drags shouldn't start at the screen edge.

## Type

| Apple style | Size / line | Here |
| --- | --- | --- |
| Large title | 34 / 41 | `page-title` is larger on purpose |
| Title 2 | 22 / 28 | section titles |
| Headline, Body | 17 / 22 | main reading text |
| Subhead | 15 / 20 | secondary lines |
| Footnote | 13 / 18 | labels, captions |
| Caption 2 | 11 / 13 | the smallest allowed |

- **Nothing under 11 px.** Avoid thin weights.
- Let text grow to 200% without cutting words or hiding controls. Use `rem`, let rows get taller,
  and stack side-by-side items. Never block zoom.
- `system-ui` gives San Francisco on Apple devices. Don't upload or embed Apple's fonts, and don't
  copy SF Symbols into the site: their licence is for apps on Apple's platforms. Draw our own in
  `icons.tsx`.

## Navigation

- The tab bar is for places, not actions, uses one-word labels, and stays visible except under a
  sheet. Five tabs at most. Our centre "Add" is an action, a known exception.
- Badges only for something that needs attention.
- Every deeper page has a clear way back in the top left, and Back returns to the same scroll
  position and filters. A site saved to the Home Screen has no browser Back button.
- A large title that shrinks into the top bar on scroll keeps people oriented.
- One or two prominent buttons per screen. Mark the preferred choice by style, not size. A
  destructive action is never the prominent one.

## Sheets

Use a sheet for one short task tied to the page, one at a time. Cancel at the top left, Done at the
top right, never Done alone. Swipe down and tap outside also close it, and unsaved changes ask first.
Half height suits a quick choice; full height suits writing. A small bar at the top shows it can be
resized. A long flow deserves its own page.

## Layout

- Respect the safe areas (notch, home bar) with `env(safe-area-inset-*)`. They stay at 0 unless the
  page's viewport sets `viewportFit: "cover"`, so check that in `src/app/layout.tsx` first, and test
  the top bar whenever it changes.
- Lay out by available width, never by device name. Avoid fixed widths.
- The folding iPhone Duo opens from a narrow to a wide, squarish screen, and Safari can be any size on
  iPad. Check widths between phone and desktop (about 600 to 900) and short heights. Prefer an even
  number of columns, and don't lose scroll position or typed text when the width changes.
- Show the important things first; put the rest behind a tap.

## Colour and materials

- One colour, one meaning. If `accent` means tappable, don't use it on plain text.
- Contrast: 4.5:1 up to 17 px, 3:1 from 18 px or bold. Our own rule (4.5:1 for anything read) is
  stricter; keep it. Offer more contrast under `prefers-contrast: more`.
- **Glass belongs to controls floating above content**: the tab bar, the top bar, a toolbar. Never on
  cards, lists, covers or anything people read, and never glass on glass. Over colourful covers keep
  its icons one colour.
- On the web, glass is `backdrop-filter` blur with a mostly solid background. Keep text at 4.5:1 with a
  white and a black cover scrolled underneath, and go solid under
  `prefers-reduced-transparency: reduce` and where blur isn't supported.
- Dark mode follows the device unless the person has chosen otherwise.

## Motion

- Motion explains or responds. Keep it brief, never make people wait for it, and don't animate things
  they do constantly, such as entering scores.
- What slides up closes by sliding down.
- Under reduced motion use a fade: no zooming, sliding, bouncing or animated blur.
- Don't rely on a timer to show something important; a message with Undo needs long enough to reach it.

## Can't be done on the web

Say so instead of faking it: real Liquid Glass bending light, vibration in Safari, system context menus,
widgets and Live Activities. Sharing uses the real share sheet through `navigator.share`, with a
download as the fallback.

## Known gaps to check (December 2026)

- `BottomNav` labels are 10 px, under Apple's 11 px minimum.
- `src/app/layout.tsx` doesn't set `viewportFit`, so the safe-area spacing in the code may do nothing.

Remove a line once it's fixed.

## Checking on Apple devices

1. Every control: 44 px tap area on a phone, with space around it.
2. No text under 11 px. Text at 200%: nothing cut off or overlapping.
3. Reduced motion, more contrast and dark mode each on.
4. Bars over the lightest and darkest covers.
5. Widths 320, 390, 430, 700, 834 and 1280, and a short landscape phone.
6. Back, scroll position and typed text survive leaving and returning.
7. VoiceOver order and names, by reading the markup if no device is to hand.

Playwright can't show Safari's own bars, the keyboard, the notch or the real share sheet. List those as
"needs a real iPhone", with the exact steps for the owner to try.

## Proposing a more native look

Show the owner two or three directions on real pages, phone first, from "same look, native behaviour" to
"fully Apple-like". Say for each which of their current rules would change. After they choose, update
`designing-archive-pages`, `reviewing-ui-design` and `globals.css` together, so the rules and the site
never disagree.
