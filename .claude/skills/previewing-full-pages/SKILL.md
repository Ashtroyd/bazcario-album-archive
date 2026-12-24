---
name: previewing-full-pages
description: Runs the whole signed-in archive against a private local database with made-up albums and friends, then screenshots every page or measures load time and database round trips. Use to see how real pages look with data, to compare before and after a redesign, to check a page at phone width, or when asked why a page is slow.
---

# Previewing full pages

`previewing-ui` renders single components on a scratch page. This runs the real
app, signed in, with a full library, so it catches what only shows up in a
finished page: clipped layouts, long pages, waiting on the database. Nothing
here touches the live project, and every album and person is invented.

Needs PostgreSQL and root (both present in the cloud container). On a Mac it
needs no root; set it up once with:

```bash
brew install postgresql@17 postgrest
npm i --no-save @playwright/test@1.61.1 && npx playwright install chromium
```

`npm ci` removes the second one, so repeat that line afterwards.

## 1. Start the private copy

```bash
.claude/skills/previewing-full-pages/scripts/stack.sh up
```

It applies every file in `supabase/migrations`, adds the sample data and serves a
stand-in Supabase API on port 54321. Build and start the app against it:

```bash
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=preview SUPABASE_SERVICE_ROLE_KEY=preview-service
export SPOTIFY_CLIENT_ID= SPOTIFY_CLIENT_SECRET=
npm run -s build
npx next start -p 3300
```

The exports matter most on a computer with a `.env.local`: that file holds the
live keys, and anything not set here is read from it, during the build too.

Run the last one in the background. Sign in as `sam@example.test`, any password.

## 2. Look

```bash
node .claude/skills/previewing-full-pages/scripts/pages.mjs --widths 390,1280 --dark
```

Screenshots land in `.ui-preview/` (ignored by git). It lists pages with content
cut off at the right edge or console errors. Then **open the pictures**: most
design faults (a page ten screens long, wrong emphasis, unreadable text on a
cover) are not something a script reports.

- One page: `--routes /,album:0,/recap/year`.
- `album:0` is finished, `album:2` is part-rated, `album:11` has very long titles.
- `--fold` captures only the first screen; `--scale 2` for pictures someone will see.

## 3. Measure

```bash
node .claude/skills/previewing-full-pages/scripts/pages.mjs --measure --latency 33
```

`--latency` delays each database call by that many milliseconds. Use the real
figure from the Supabase edge logs: in December 2026 it was about 293 ms from
Washington and 33 ms from London. "In a row" is the longest chain of calls that
waited for each other, and it matters more than the total: page time is roughly
that number × latency. `--verbose` lists each call.

Use a production build, never `next dev`. These are simulated times, so say so
when reporting them.

## 4. Stop

Stop the `next start` you launched, then:

```bash
.claude/skills/previewing-full-pages/scripts/stack.sh down
```

`stack.sh reset` reloads the sample data. Change the sample library in
`scripts/data.mjs`. After a migration adds a table, seed it in `scripts/seed.mjs`.
