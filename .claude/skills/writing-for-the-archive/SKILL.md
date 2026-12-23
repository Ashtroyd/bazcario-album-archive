---
name: writing-for-the-archive
description: Voice and wording for the album archive - labels, empty states, errors, notifications, feature tour, share text, README and release notes. Use when adding or reviewing any text people read in the site, or when explaining a new feature.
---

# Writing for the archive

## The voice

A friend with good taste and no need to prove it. Warm, short, specific, a little dry.
British spelling ("favourite", "colour"). Music words where they're natural ("record",
"listen"), never jargon or slang that will date.

Lines already on the site that get it right:

- "Good records. Familiar faces. A few differences of opinion."
- "Save a record for later. Press play when you're ready."
- "Score every track on an album and it appears in your charts."
- "You're all caught up."

Avoid: exclamation marks, "Oops", "Awesome", "Unlock", "Elevate", emoji in the interface
(reactions are the exception), and anything that sounds like marketing.

## Rules

- Sentence case. `…` not `...`. Contractions are good.
- Say what the person gets or does, not what the system did.
- One idea per sentence. Cut the first sentence and see if anything is lost.
- Keep the site's words: **score** (a number for a track or album), **rate** (the act),
  **finished** / **part-rated** albums, **Library**, **Queue**, **Diary**, **Lists**,
  **Charts**, **Activity**, **friends**. Don't introduce a second name for the same thing.
- Talk to "you". Use a friend's name when there's room, and "they", never a guessed gender.
- Numbers as figures ("3 tracks left"). Handle 0, 1 and many.

## By type

| Type | Pattern | Example |
| --- | --- | --- |
| Button | Verb and thing | "Save score", not "Submit" |
| Empty state | What will be here, then how to start | "No lists yet. Create one above, then add albums to it." |
| Error | What didn't happen, then what to do | "Couldn't save the list. Try again." |
| Confirm | Name what goes, and whether it can come back | "Delete this list? The albums and scores stay." |
| Notification | Who, what, which album | "Priya gave Glass Harbour a 9.1" |
| Privacy | Exactly who sees it | "Private — only me" |
| Hidden score | A reason, not a lock | "Score this track to see theirs" |
| Screen reader label | What it does, without "button" | "Remove track" |

Never blame the person, and never say something saved before it has. Wording must not give
away a hidden score: "Priya disagrees with you" already does.

## Fit

Labels must survive 320 px: tabs and buttons in one or two words. Read a sentence next to its
neighbours, because the same fact twice on a screen is a bug. Text built in code needs
checking with a long name, a long title, and 0, 1 and 2.

## Explaining features

- **Feature tour** (`src/components/FeatureTour.tsx`): only for things people can't find by
  themselves. Title under six words, body under 30. Remove a step when you add one if you can.
- **README** "Features": one bullet, bold name, what it does, who can see it, where to find it.
  Update an existing bullet before adding a new one.
- **Release note** for friends: two or three sentences on what they can do now and where.
  No version numbers, file names or credit-taking.
- **Help reply**: answer first, then steps with the exact labels on screen.

The repository and site are public or shared with friends, so never use a real person's name,
email or scores as an example. Use the invented people in
`previewing-full-pages/scripts/data.mjs`.

## Handing over

Give a table: where it appears (`file:line`), now, new, and why if it isn't obvious. Offer one
version, not three. Say which strings are built from data and what you tested them with.
