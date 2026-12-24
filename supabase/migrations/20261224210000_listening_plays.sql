-- Listening hours: one row for each song someone finished, so hours can be added up by
-- year. Private to that person: friends never see it, whatever the profile says.
-- Only the scheduled check (service role) writes. Additive only.

create table if not exists public.listening_plays (
  user_id      uuid not null references auth.users(id) on delete cascade,
  played_at    timestamptz not null,
  track_name   text not null check (char_length(track_name) between 1 and 300),
  artist_name  text not null check (char_length(artist_name) between 1 and 300),
  album_name   text check (char_length(album_name) between 1 and 300),
  -- Whose album it is, which on a compilation isn't the song's artist.
  album_artist text check (char_length(album_artist) between 1 and 300),
  cover_url    text check (char_length(cover_url) <= 500),
  -- The song's length. Null when nobody could say; those plays add no time.
  duration_ms  integer check (duration_ms between 1 and 86400000),
  -- Also what stops the same play being saved twice, and what finds a year quickly.
  primary key (user_id, played_at, track_name)
);
alter table public.listening_plays enable row level security;
revoke all on public.listening_plays from anon, authenticated;
grant select on public.listening_plays to authenticated;
grant all on public.listening_plays to service_role;

drop policy if exists listening_plays_select on public.listening_plays;
create policy listening_plays_select on public.listening_plays for select to authenticated
  using (user_id = (select auth.uid()));

-- One year of your own listening, added up here because the API returns at most 1,000
-- rows. Years are UTC, like the recaps. Runs as the caller, so the policy above applies.
create or replace function public.my_listening(p_year integer)
returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with plays as (
    select *, coalesce(duration_ms, 0)::bigint as ms
    from public.listening_plays
    where user_id = (select auth.uid())
      and played_at >= make_timestamptz(greatest(2000, least(p_year, 2999)), 1, 1, 0, 0, 0, 'UTC')
      and played_at < make_timestamptz(greatest(2000, least(p_year, 2999)) + 1, 1, 1, 0, 0, 0, 'UTC')
  ), months as (
    select extract(month from played_at at time zone 'UTC')::int as month, sum(ms) as ms
    from plays group by 1
  ), albums as (
    select (array_agg(album_name order by played_at desc))[1] as name,
      (array_agg(coalesce(album_artist, artist_name) order by played_at desc))[1] as artist,
      (array_agg(cover_url order by played_at desc) filter (where cover_url is not null))[1] as cover,
      sum(ms) as ms, count(*) as plays
    from plays where album_name is not null
    group by lower(album_name), lower(coalesce(album_artist, artist_name))
    order by sum(ms) desc, count(*) desc, 1, 2 limit 10
  ), artists as (
    select (array_agg(artist_name order by played_at desc))[1] as name, sum(ms) as ms, count(*) as plays
    from plays group by lower(artist_name)
    order by sum(ms) desc, count(*) desc, 1 limit 10
  )
  select jsonb_build_object(
    'ms', (select coalesce(sum(ms), 0) from plays),
    'plays', (select count(*) from plays),
    'unknown', (select count(*) from plays where duration_ms is null),
    'days', (select count(distinct (played_at at time zone 'UTC')::date) from plays),
    'months', (select coalesce(jsonb_agg(to_jsonb(m) order by m.month), '[]') from months m),
    'albums', (select coalesce(jsonb_agg(to_jsonb(a) order by a.ms desc, a.plays desc, a.name, a.artist), '[]') from albums a),
    'artists', (select coalesce(jsonb_agg(to_jsonb(a) order by a.ms desc, a.plays desc, a.name), '[]') from artists a),
    'years', (select coalesce(jsonb_agg(y order by y desc), '[]') from (
      select distinct extract(year from played_at at time zone 'UTC')::int as y
      from public.listening_plays where user_id = (select auth.uid())) every_year)
  );
$$;
revoke execute on function public.my_listening(integer) from public, anon;
grant execute on function public.my_listening(integer) to authenticated;
