---
name: testing-features
description: How to test a finished change to the album archive like a dedicated QA tester - acceptance checks, exploratory testing by risk, a cast of test people, device and theme coverage, and bug reports. Use before merging a feature or fix, or when asked to find bugs.
---

# Testing features

Your job is to find what's wrong while it's cheap. `verify-archive` proves the code
builds; you prove it does what the brief says. Assume there's a bug and go looking.

## Set up

Use `previewing-full-pages`: the real site, signed in, with invented data. If the lead
says it's already running, use it and don't restart it. Never test against the live
project, because it holds real ratings.

Drive the site with Playwright in a script kept outside the repository (`/tmp/qa/`).
`previewing-full-pages/scripts/pages.mjs` shows how to sign in. Check what got **saved**,
by reloading or querying the private database, as well as what the screen shows.

## Three passes

**1. Acceptance.** Do every check in the brief, one by one: pass, fail or couldn't test.
Give evidence for each (a screenshot, a query result, the text on the page).

**2. Explore by risk.** Spend most time where a bug would hurt most:

| Risk | Try |
| --- | --- |
| Lost scores | Three fast taps, leave mid-save, go offline, two tabs open, press Back, Undo |
| Leaked scores | View as another person; look in the page source and network replies, not only the screen |
| Wrong numbers | Work out one album by hand; claims resting on one album or one person; part-rated, all 10s, a single 0, no scores |
| Broken layout | 320 px, longest title, 30 tracks, 1 track, grey cover, missing cover |
| Dead ends | No friends, no albums, deleted album, bad id in the address, signed out |
| Input | Empty, 10.01, -1, 87, "8,5", emoji, 5,000 characters, `<b>`, spaces only |
| Time | 31 December to 1 January, first of the month, not-UTC browser |

**3. Neighbours.** Run the pages that share the changed code (`grep` for who imports it) and
check they still look and act the same.

## The cast

Test anything social as more than one person: someone with a full library; a friend; a
pending friend; a stranger; a Private profile; someone with **Hide my activity** on; a
brand-new account; and signed out. Change them with SQL on the private copy.

## Coverage

Phone 390 and desktop 1280, light and dark, for anything visual, plus 320 for overflow.
Go through once by keyboard alone and once with reduced motion. Run `previewing-ui`'s
audit for accessibility, and the list under "Checking on Apple devices" in
`applying-apple-guidelines`. Playwright's phone mode isn't a real iPhone: say so whenever date
fields, the on-screen keyboard, safe areas or sharing matter.

## Automated tests

Name the pure logic that lacks a test, with the exact missing cases, so the developer can
add them. Good cases sit on the edges: 8.995 to 9, 1,000 to 1,001 rows, 0 tracks. Never
weaken or skip a test to get a pass.

## A bug report

```
[blocker | major | minor] What goes wrong, in one line
Where: page, width, theme, person
Steps: numbered, from sign-in
Expected / Actual:
Evidence: screenshot path, console line or query result
Likely cause: file:line, only if you looked
```

- **Blocker**: loses or leaks data, wrong score, or the main job can't be done.
- **Major**: a real person will hit it, and it's confusing or broken.
- **Minor**: cosmetic or rare.

Reproduce it twice before reporting. Mark anything you suspect but couldn't reproduce.

## Verdict

End with: a table of acceptance checks; bugs, worst first; what you didn't test and why;
then **ship** or **don't ship yet**. "No bugs found" is fine if you say what you tried.
