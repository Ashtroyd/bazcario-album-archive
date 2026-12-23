---
name: securing-and-hosting
description: Privacy review, secret handling, deployment checks and live troubleshooting for the album archive on Vercel and Supabase. Use when a change touches sign-in, policies, tokens, invites, public pages, environment variables or scheduled jobs, after a deploy, or when the live site is slow or failing.
---

# Security and hosting

`live-data-check` is the read-only health check and `supabase-change` the migration
steps. This covers what to look for and how to respond.

## What matters here

A private site for friends: no payments, no admin panel. Rank findings by real harm:

1. Someone sees scores, notes or listening that a person set to private.
2. Someone changes or deletes another person's ratings.
3. A key or token leaks. The service-role key opens everything.
4. Real ratings are lost.
5. The site is down, or a provider blocks it.

Generic hardening with no path to one of these is a note, not a finding.

**The repository is public.** Report a hole that is live now only to the lead, never in a
commit, pull request, comment or test name, until it's fixed.

## Reviewing a change

Read the diff, then ask of each new way in (page, server action, API route, database
function, table):

- **Who can call it?** The site's own pages don't count as a limit. Anyone with an account
  has the public key and can call any table, function or action directly.
- **Whose data can it name?** Swap in another person's id. Where exactly is that refused?
- **What comes back?** Look at the raw reply and client component props for extra fields:
  email, notes, hidden scores.
- **Every privacy state**: Friends, Public, Private, Hide my activity, Share what I'm
  playing, pending, unfriended. A new table or feed must respect all of them.
- **What if the profile or friendship changes later?** Old links, stored pictures, reactions
  and notifications keep working when they shouldn't.

Then check specifically:

| Area | Look for |
| --- | --- |
| Tables | RLS on, a policy per action, `with check` on updates, grants no wider than needed |
| Functions | `security definer` with an empty `search_path`, a caller check, execute revoked from `public` and `anon` |
| Admin client | Used only after authentication, always filtered by user id, never imported by client code |
| `PUBLIC_PATHS` in `src/lib/supabase/middleware.ts` | Matching is by prefix, so a new entry opens everything beneath it |
| Redirects | `redirect` or `next` values stay on this site (`//evil.example` counts as outside) |
| Tokens and invites | Random, stored hashed, expire, can be cancelled, single use where it matters, not logged |
| Uploads and links | File type and size limits; server fetches only go to known hosts |
| Counts and errors | They don't reveal that something private exists |

Prove a serious finding on the private copy (`previewing-full-pages`) by acting as another
person. Never try it on the live site.

## Secrets

- Only `NEXT_PUBLIC_*` values may reach the browser. After a build,
  `grep -rl "service_role\|sb_secret_" .next/static` must find nothing.
- Keys live in Vercel (Production and Preview), GitHub Actions secrets and `.env.local`.
  Changing one means changing every copy, then redeploying: Vercel reads them at build
  and start.
- Vercel refuses `NEXT_PUBLIC_` variables saved as Secret; they go in as Config.
- Never print a key, even part of one. Say which variable and where it's set. If one is
  exposed, replace it first and tidy up second.

## Hosting

- Vercel functions run in Frankfurt (`fra1`), beside the database (`eu-central-1`). Moving
  one without the other slows every query.
- Pushing to `main` deploys. Order for a database change: add the new thing, deploy code
  that uses it, remove the old thing later. Each step must work with the code on either side.
- Scheduled work: Supabase `pg_cron` calls `/api/cron/check-releases` every 30 minutes with
  `CRON_SECRET`; a daily GitHub Action is the backup.

**After a deploy**: check it's ready and is the expected commit, open the sign-in page, look
for new runtime errors, then compare with before. **If it's broken**: recommend rolling back
to the last good deployment first and finding the cause second. Rolling back code doesn't
undo a migration, so say whether the old code works with the new schema.

**When it's slow**: count database calls "in a row" (`previewing-full-pages --measure`) before
blaming hosting.

You recommend; the lead acts. Don't change live settings, keys, policies or deployments.

## Report

Per finding: severity (**high**, **medium**, **low**), who could do what to whom, `file:line`,
proof, and the smallest fix. Then what you checked and found sound, and "ship" or "fix
first". The owner has decided not to use leaked-password protection, and isn't chasing
Supabase's general advisor warnings; don't raise either unless one is a real path to harm.
