---
name: designing-archive-pages
description: Design direction for the album archive - hierarchy, Archivo type, colour from covers, track bars, phone-first layout, states and motion - and how to write a design spec or judge a finished screen. Use when laying out a new page, redesigning one, or reviewing screenshots.
---

# Designing archive pages

`reviewing-ui-design` holds the pass/fail rules and `applying-apple-guidelines` how the site should
behave on Apple devices. This is about what makes a page
*good*: the decisions to make before those rules apply.

## The idea

A printed music annual that people can argue with. The interface is quiet, neutral
and square, so the covers and scores are loud. If a page would look the same with the
covers removed, the design isn't using what makes it this site.

- **Colour comes from covers.** Pages are grey; the album page takes its hue from the
  artwork through `--hue` and `--tint` (`src/lib/coverTint.ts`, `.sleeve` in
  `globals.css`). Never pick a decorative colour. `accent` is for actions, `sage` and
  `star` for score meaning.
- **Archivo is the voice.** Page titles, sections, album names and scores, heavy and
  wide. Long titles get *narrower* before they get smaller (`font-stretch`, see
  `.sleeve-title`). Use its size and width range; two sizes that nearly match look like
  a mistake. Sentences and controls stay in the plain font.
- **Track bars are the signature.** One bar per track shows an album's shape at a
  glance: where it peaks, where it sags. Reach for them before inventing another chart.
- **Square.** Only people, count badges and dots are round.
- **Hairlines and space, not boxes.** Cards inside cards are a sign of missing hierarchy.

Never: record spines on a shelf, coloured blocks behind albums, gradients or glows as
decoration, anything laid over cover art, an album page top that isn't symmetrical.

These are the owner's rules. They have said they're open to a more native Apple look, so a redesign
may propose changing them, but nothing changes until the owner has seen and picked a direction.

## Deciding a layout

1. **One job.** Write the question the page answers ("What did we disagree on?"). The
   answer is the biggest thing on the first phone screen.
2. **Rank everything else.** Primary, supporting, on tap, gone. Most pages improve by
   moving things to the last two.
3. **Phone first, 390 px.** Then ask what 1280 px *adds*: columns, comparison side by
   side, larger art. A stretched phone page isn't a desktop design.
4. **Use real shapes.** A 1-track single, a 30-track album, a 70-character title, a grey
   cover, a white cover, someone with no picture, 0 friends, 8 friends.
5. **Give the page one moment** worth remembering (a big number, a cover, a shape of
   bars) and keep the rest plain around it.

Before designing, look at the neighbours: run `previewing-full-pages` and open the
library, album and year recap pages. New work should look like their sibling, not a copy.

## States and motion

Design empty, loading, part-rated, private and error states with the page, not after.
An empty state is an invitation: say what will be here and give the one action that
fills it.

Motion explains a change: a score landing, a cover travelling from grid to page. Ease
out with `cubic-bezier(0.22, 1, 0.36, 1)`, 0.18–0.5 s, `transform` and `opacity` only,
and still under reduced motion. One orchestrated moment beats movement everywhere.

## A design spec

```
Page and its one job:
First phone screen, top to bottom:
Rest of the page, in order:
At 1280 px, what changes:
Type and colour: existing classes for each part (page-title, stat, album-name…)
Interactions: tap, hover, keyboard, what animates
States: empty / loading / part-rated / private / error
Reuse: existing components. New: only what's missing, and why.
```

Name real classes and components, so the developer doesn't have to guess. Add a small
text sketch when position matters.

## Judging a finished screen

Open every picture: 390 and 1280, light and dark. Then:

1. **Squint.** What do you see first? Is it the page's one job?
2. **Cover the covers.** Does the rest hold together in grey?
3. **Look for the worst case**, not the nicest album.
4. **Compare with the neighbours** for spacing, heading size and tone.
5. Walk the `reviewing-ui-design` rules.

Report findings as **must fix** (breaks the job, unreadable, inaccessible, against a
standing rule), **should fix** (weak hierarchy, inconsistent) or **could** (taste). Give
the screen, the file if you know it, what's wrong and the exact change. End with "ship"
or "not yet". Say plainly when something is good, so it isn't "improved" away.
