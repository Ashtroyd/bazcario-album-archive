# 🎧 Bazcario's Album Archive

**Live at [bazcario-album-archive.vercel.app](https://bazcario-album-archive.vercel.app)**
— pushes to `main` deploy automatically. GitHub Actions CI type-checks, lints,
tests and builds every push.

A full-stack web app that replaces a personal album-rating spreadsheet. Rate
albums **track-by-track**, sync across devices via accounts, friend other users,
and compare ratings side-by-side. Ratings are **friends-only by default**,
enforced at the database level with Supabase Row Level Security.

Built with **Next.js 16 (App Router) + React 19 + TypeScript**, **Supabase**
(Postgres, Auth, Storage, RLS), and **Tailwind CSS v4**. Deploys to **Vercel**.

---

## Features

- **Albums & tracks** — add albums (with auto-fetched cover art), per-track
  ratings (0–10, .01 precision), replay value, and notes.
- **Auto overall** — each album's overall score is the average of your track
  ratings, recomputed automatically by a DB trigger. Scores carry a tier word
  (Essential, Great, Good…), a Draft badge until every track is rated, and,
  when track lengths are known, a length-weighted average beside the mean.
- **Diary** — log each listen of an album (date, relisten, optional note). Your
  album score is saved with each listen, so the album page shows how it changed
  across listens. Library → Diary lists every listen by month.
- **Lists** — ranked or unranked collections of albums with a note per album
  (e.g. a discography ranking). Friends can view them, following your profile
  visibility. Library → Lists.
- **Charts** — your top albums all-time, by decade or by release year.
  Library → Charts.
- **Monthly recap** — albums rated or revisited by their latest saved update,
  monthly favourite songs (or favourites from those albums), and current
  visible score disagreements with accepted friends. Download a PNG without
  notes or friends’ names from Home or Profile. Months use UTC; recaps are
  live summaries, not frozen historical snapshots.
- **Year in music** — `/recap/year?year=2026` or `?year=all`: top albums,
  rating age (score-weighted average release year), kindest and toughest
  months, most-rated genre, an activity heat map with your longest streak, and
  your biggest disagreement with a friend. Shareable PNG card.
- **Friends' activity** — Home and Activity → Friends show friends' ratings,
  listens, comments and added albums. React to a rating or listen with one of
  six emoji; reactions show up in the owner's notifications. Profile → Edit has
  **Hide my activity**, which keeps your ratings, listens and added albums out
  of friends' feeds and notifications.
- **Friends are listening** — Home shows what accepted friends are playing in
  Spotify, or played in the last day, and links to the album if it's in the
  archive. It comes from the Spotify extension and is off until each person
  turns on **Share what I'm playing** (in the extension or on Profile). Only the
  latest track is kept; turning it off, or **Hide my activity**, deletes it.
- **Taste match** — how alike two friends' highs and lows are on tracks both have
  scored (50% = unrelated). A friend's profile explains it (the albums you agree
  and split on most) and suggests their top-scored albums you haven't rated.
- **Group compare** — `/album/[id]/group`: you and up to 8 friends side by
  side, per track, with the most divisive and most agreed-on tracks.
- **Library** — your albums, your friends' or everything, with a bar per track.
  Covers with scores, covers only or a list (remembered per browser). Search and
  sorting (recent, highest, most argued over, colour, year, A to Z) happen in the
  browser and stay in the address.
- **Listening queue** — private Want to listen / Listening lists, with Save for
  later on friends’ discoveries. Rated is derived from real track scores;
  removing a queued album never removes ratings or notes. Find it in Library → Queue.
- **Invite link** — Friends → Invite link makes one reusable link per person.
  Whoever opens it (signing up first if needed) and agrees becomes a friend
  straight away. Replacing the link stops the old one working.
- **Friends** — send/accept/decline requests, search by name or email, view a
  friend's profile and scores (gated by RLS).
- **Send to a friend** — send an album to one or more friends, with an optional
  note, from the ⋯ menu on its page. It shows under **Sent to You** in their
  Activity → Updates, where only they see it. You can take it back at any time.
- **Rate together** — invite a friend from the ⋯ menu on an album. Once they accept,
  you can’t see each other’s scores, notes or comments on it until you’ve both
  scored every track. Then both sets appear.
- **Compare** — you vs. a friend, track-by-track, with the biggest rating gaps
  highlighted.
- **Comments** — per album and per track (open "Comment" under any track).
- **Artist pages** — tap an artist’s name on an album (or in Stats, or your
  followed artists) for all their albums, your average and top tracks, your
  songs by them and a Follow button that adds their new releases. Friends are
  named, but their scores never show here.
- **Stats** — genres and artists you score highest, openers against closers, your
  steadiest and most uneven albums, score distributions, decades,
  replay-value mix, and your highest/lowest scores (Account menu →
  Stats).
- **Export** — download your own ratings as CSV (one row per track) or Excel
  (Albums, Tracks and Songs sheets) from the Stats page.
- **Notifications** — friend requests, comments on albums or tracks you created
  or rated, friends rating albums you've rated, and a call-out when their score
  is 2+ points away from yours.
- **Profile** — avatar upload, display name, and stats (avg rating, top genre).
- **Spotify extension** — rate the currently playing track, set replay value,
  and write notes directly inside Spotify through Spicetify, either as part of
  an archived album or as an independent song rating.
- **Song ratings** — search Apple Music and keep a standalone song library
  whose scores do not change album averages. Songs rated from the Spotify
  extension link to the same entry.
- **Announcements** — follow artists (Apple Music search plus a MusicBrainz
  type/country/years-active line for disambiguation) and see their new
  releases in a dedicated feed. Older Spotify follows get a review list to
  confirm each Apple Music match or keep the artist on Spotify. A scheduled
  job checks Apple Music (and Spotify for kept artists) every 30 minutes.
  Following is per-user; the release cache is shared, so once one person
  follows an artist everyone sees its history.

---

## Prerequisites

- Node.js 20+ (tested on 22) and npm.
- A free [Supabase](https://supabase.com) project.

---

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Create a Supabase project & add credentials

In the Supabase dashboard, open **Settings → API** and copy the values into a
local env file:

```bash
cp .env.local.example .env.local
```

Fill in:

| Variable | Where to find it |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Settings → API → Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Settings → API → `anon` `public` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Settings → API → `service_role` key (server-only; used by imports and authenticated Spicetify requests) |
| `SPOTIFY_CLIENT_ID` / `SPOTIFY_CLIENT_SECRET` | [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) → create an app → Settings (Client Credentials flow, no redirect URI needed). Used by Announcements. |

`.env.local` is git-ignored — never commit it.

### 3. Apply the database schema

Open **SQL Editor** in the Supabase dashboard, paste the contents of
[`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql), and
**Run**. (Or, with the Supabase CLI: `supabase db push`.)

This creates all tables, enums, the auto-profile and auto-overall triggers, the
friends helper functions, every RLS policy, and the `covers` / `avatars` storage
buckets. The script is idempotent and safe to re-run.

Later timestamped migrations, including Spicetify access and standalone song
ratings, live in the same folder — apply every migration in filename order.

### 4. (Optional) Enable Google sign-in

Email/password works out of the box. For the **Continue with Google** button:

1. Create an OAuth client in Google Cloud Console.
2. In Supabase: **Authentication → Providers → Google**, paste the client ID/secret.
3. Add `https://<your-project-ref>.supabase.co/auth/v1/callback` as an authorized
   redirect URI in Google, and your app origin under **Authentication → URL
   Configuration**.

> **Tip:** For quick local testing, you can turn off **Authentication → Sign In /
> Providers → Confirm email** so new sign-ups can log in immediately.

### 5. Run the app

```bash
npm run dev
```

Open <http://localhost:3000>, sign up, and start rating.

---

## Importing the spreadsheet

> Optional — only relevant if you're migrating your own existing
> album-rating spreadsheet. Skip this section otherwise; sign up in the app
> and start rating directly.

A one-time importer loads `Bazcario's Album Archive.xlsx` into Supabase.

- **Listener 1** (spreadsheet columns A/B) → your account (`IMPORT_OWNER_EMAIL`).
- **Listener 2** (columns H/I) → a friend placeholder (`IMPORT_FRIEND_EMAIL`).
- Both accounts are created (if missing) and friended automatically.

Set the `IMPORT_*` values in `.env.local`, then:

```bash
# Preview only — parses the spreadsheet, writes scripts/import-report.json,
# and flags anything that needs review. No database writes.
npm run import:dry

# Live — creates users, albums, tracks, and ratings (idempotent).
npm run import
```

The importer **does not guess**. For the bundled data it correctly:

- skips Listener 2's Pureflow Pt.1 ratings (the only value is a corrupt
  spreadsheet serial, not a 0–10 rating);
- flags the `LEMONADE` vs `Lemondade` track-name typo and matches by row
  position instead of merging silently;
- normalizes mixed date formats (`46164` serial and `29.05.2026` text).

After importing, sign in as `IMPORT_OWNER_EMAIL` with `IMPORT_DEFAULT_PASSWORD`
and change the password.

---

## Visibility model (RLS)

- **Albums, album tracks, and songs** are a shared catalog — any signed-in user
  can see and rate them, so any number of friends can rate the same recording.
- **Ratings, track ratings, and profiles** are **friends-only by default**:
  visible to you, your accepted friends, or anyone whose profile is `public`.
- The `profiles.visibility` enum (`friends` | `public` | `private`) and its
  policies are already in place for a future public/private toggle — the UI for
  it is intentionally out of scope for v1.

All of this is enforced in Postgres (see the policies in the migration), not just
in the UI.

---

## Deploy to Vercel

1. Fork or clone this repo, then [import it in Vercel](https://vercel.com/new).
2. Add the env vars `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and
   `SUPABASE_SERVICE_ROLE_KEY`. The service-role key is server-only and is used
   to authenticate restricted Spicetify connection tokens.
3. In Supabase **Authentication → URL Configuration**, add your Vercel domain to
   the **Site URL** and **Redirect URLs** (and update the Google redirect URI if
   using Google).

### GitHub Actions (Announcements release check)

Add these as repo secrets (Settings → Secrets and variables → Actions):
`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SPOTIFY_CLIENT_ID`,
`SPOTIFY_CLIENT_SECRET`.

[`.github/workflows/check-artist-releases.yml`](.github/workflows/check-artist-releases.yml)
runs every 30 minutes, fetches each followed artist's albums/singles from
Spotify, and caches anything new in `artist_releases`.

---

## Project structure

```
src/
  proxy.ts                     # session refresh + route protection (Next 16 "proxy")
  lib/
    supabase/{client,server,admin,middleware}.ts
    auth.ts  types.ts  utils.ts  coverart.ts  spotify.ts  musicbrainz.ts
  app/
    (auth)/{login,signup}/     # public auth pages
    (app)/                     # protected shell (nav + auth guard)
      page.tsx                 # dashboard
      albums/  songs/  album/[id]/  album/new/
      album/[id]/compare/[friendId]/
      friends/  friends/[id]/  profile/  announcements/
    auth/callback/route.ts     # OAuth / email-confirm callback
    actions/                   # server actions (albums, ratings, friends, comments, artists, ...)
  components/                  # UI (AlbumCard, album/AlbumSheet, Comments, ...)
supabase/migrations/            # 0001_init.sql, ..., 0007_artist_follows_spotify.sql
scripts/import.ts              # one-time spreadsheet importer
scripts/checkArtistReleases.ts # scheduled job (see GitHub Actions above)
```

## Useful commands

```bash
npm run dev          # start the dev server
npm run build        # production build
npm run lint         # ESLint
npm run import:dry   # preview the spreadsheet import
npm run import       # run the live import
npm run check-artist-releases  # manually run the Announcements release check
```

## Spicetify beta

Installation and connection instructions are in the
[Spicetify extension README](spicetify-extension/README.md).
