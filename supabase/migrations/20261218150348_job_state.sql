-- Small key/value store for scheduled jobs. Used by the artist release check
-- to remember a Spotify rate-limit pause between runs, so the 30-minute
-- schedule stops calling Spotify while its quota is spent.
-- Service role only: RLS on with no policies.
create table if not exists public.job_state (
  name text primary key,
  paused_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.job_state enable row level security;
