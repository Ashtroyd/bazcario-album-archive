---
name: building-archive-backend
description: Back-end engineering for the album archive - Postgres schema, row level security, triggers and cascades, server actions, API routes and the Spotify and Apple Music integrations. Use when adding stored data, changing who can read it, writing server actions, or tracking down a database or provider bug.
---

# Building the archive's back end

`supabase-change` has the migration steps and `archive-feature` the file layout. This
covers the design decisions and the traps this database has.

## You never touch the live project

Write the migration file and prove it on the private copy
(`previewing-full-pages/scripts/stack.sh up`; it applies every migration in order).
The lead applies it live, after the owner agrees. If you need a fact from the live
database, ask the lead for it and give the exact read-only query.

## Security lives in the database

- Row level security decides who sees a row. A check only in TypeScript isn't security,
  because anyone signed in can call the Supabase API directly with the public key.
- Rows friends may see: `public.can_view_user((select auth.uid()), user_id)`. Private
  rows: `user_id = (select auth.uid())`. The `(select …)` lets Postgres work it out once
  per query instead of once per row.
- Write one policy per action and set the role (`to authenticated`). An update policy
  needs both `using` and `with check`, or a row can be handed to someone else.
- Policies can't limit columns. For "you may see that it exists but not the score",
  return only the allowed fields from a function, or keep the secret in its own table.
  Hidden-until-both-finish features need this: **filtering in the page isn't hiding.**
- `security definer` functions run with full rights. Always `set search_path = ''`, use
  full names (`public.albums`), check `auth.uid()` inside, and `revoke execute … from
  public, anon` before granting to `authenticated`. Trigger-only ones go in `private`.
- `createAdminClient()` skips every policy. It's only for the extension API and scheduled
  jobs, and always after the caller is authenticated; then filter by their user id yourself.

## Triggers and cascades

- `recalc_overall_rating` runs on every insert, update and delete in `track_ratings` and
  owns `ratings.overall_rating`. App code never writes that column.
- Triggers also fire when rows go through a cascade. By then the parent may already be
  gone, so a trigger that writes a child row can break the whole delete.
  `keep_old_track_rating` shows the guard: check that the parents still exist.
- Albums are **shared**. `albums.created_by` is whoever added it, not an owner, and other
  people's scores hang from that album. Think about whose data a cascade removes.
- For every new table, decide what happens when the person, the album or the friendship
  is deleted, and test each one.

## Queries

- The API returns at most 1,000 rows. Use `paginate` for a whole library, with a stable
  `order`.
- Avoid `.in()` with a long list; the URL gets too long.
- Index every foreign key and the columns a policy filters on.
- Rules that must hold when two people act at once belong in a unique constraint, not in
  "select, then insert". Treat `23505` as "already done", as `reactions.ts` does.

## Server actions and routes

- Treat every argument as hostile: check the user, the id's shape, the allowed values and
  the length. Actions can be called by hand with anything.
- Return `{ ok: true } | { ok: false, error }` with friendly wording. Log the real error;
  never return it.
- Check `error` on every Supabase call. A policy that blocks an update gives **no error and
  zero rows**, so use `.select()` when it matters that something changed.
- Revalidate every page that shows the data.
- Links people share (invites): long random token, only its hash stored, an expiry, a way
  to cancel, and no use of the inviter's private data before sign-in. `src/lib/extension/auth.ts`
  shows hashed tokens.

## Music providers

- Spotify limits requests hard. `src/lib/spotify.ts` and the `job_state` table handle pausing;
  go through them, never around. Apple Music search (`src/lib/appleMusic.ts`) needs no key.
- Give every outside call a timeout, and make the page work without it.
- Match by provider id where there is one. Titles differ in case, punctuation, "(Deluxe)"
  and "feat."; `appleMusic.ts` already normalises them.
- A new cover host goes in both `next.config.ts` and `isProviderCoverUrl`.

## Testing

- Pure rules go in `src/lib/<thing>.ts` with a `.test.ts` beside them.
- Policies get a rollback-only file in `supabase/tests/`, like `now_playing_rls.sql`. Try
  the owner, a friend, a pending friend, a stranger and signed out, for reading **and**
  writing. The "must fail" cases matter most.
- For a bug: reproduce it on the private copy first, then fix it, then show the same steps
  passing.

## Before handing over

Give the lead: files changed; the migration in plain words (what it adds or changes,
whether it can be undone, whether old code still works while it's applied); test output;
and types the front end needs.
