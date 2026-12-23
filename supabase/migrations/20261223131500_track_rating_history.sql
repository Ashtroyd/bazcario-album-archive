-- Score history: when a track score is changed or cleared, keep the old one.
-- Additive only: existing scores and the overall-rating trigger are untouched.

create table if not exists public.track_rating_history (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  track_id    uuid not null references public.tracks(id) on delete cascade,
  rating      numeric(5,2) not null,
  -- When this score was given, and when it was changed or cleared.
  scored_at   timestamptz not null,
  replaced_at timestamptz not null default now()
);
create index if not exists track_rating_history_user_track_idx
  on public.track_rating_history (user_id, track_id, replaced_at desc);
create index if not exists track_rating_history_track_idx
  on public.track_rating_history (track_id);

-- Private to the person who scored. Only the trigger writes.
alter table public.track_rating_history enable row level security;
revoke all on public.track_rating_history from anon, authenticated;
grant select on public.track_rating_history to authenticated;
grant all on public.track_rating_history to service_role;
drop policy if exists track_rating_history_select on public.track_rating_history;
create policy track_rating_history_select on public.track_rating_history for select to authenticated
  using (user_id = (select auth.uid()));

create schema if not exists private;
create or replace function private.keep_old_track_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  given timestamptz;
begin
  -- track_ratings.updated_at is when a track was first scored; edits leave it
  -- alone. A later score dates from the last change recorded here.
  select greatest(old.updated_at, max(h.replaced_at)) into given
    from public.track_rating_history h
    where h.user_id = old.user_id and h.track_id = old.track_id;

  -- A score replaced within the hour is a correction, or the first half of one
  -- (tapping 8, then .4), not a change of mind.
  if given > now() - interval '1 hour' then
    return null;
  end if;

  -- Deleting an album or an account cascades to its scores: keep nothing then.
  if not exists (select 1 from public.tracks t where t.id = old.track_id)
     or not exists (select 1 from public.profiles p where p.id = old.user_id) then
    return null;
  end if;

  insert into public.track_rating_history (user_id, track_id, rating, scored_at)
    values (old.user_id, old.track_id, old.rating, given);
  return null;
end;
$$;
revoke all on function private.keep_old_track_rating() from public;

drop trigger if exists track_ratings_keep_changed on public.track_ratings;
create trigger track_ratings_keep_changed
  after update of rating on public.track_ratings
  for each row
  when (old.rating is distinct from new.rating)
  execute function private.keep_old_track_rating();

drop trigger if exists track_ratings_keep_cleared on public.track_ratings;
create trigger track_ratings_keep_cleared
  after delete on public.track_ratings
  for each row
  execute function private.keep_old_track_rating();
