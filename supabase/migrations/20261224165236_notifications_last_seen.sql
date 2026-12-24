-- When each person last opened their updates, so the badge on Activity can count
-- what is new. 0003_notifications.sql adds the same column, but it was never run
-- on the live project. Running this where the column already exists changes nothing.
--
-- Everyone starts as up to date from the moment this runs. Nothing else in the
-- table changes. If something else is using it, give up instead of making it wait.
set lock_timeout = '5s';

alter table public.profiles
  add column if not exists last_seen_notifications timestamptz not null default now();
