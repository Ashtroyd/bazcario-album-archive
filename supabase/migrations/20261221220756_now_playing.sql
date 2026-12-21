-- Now playing: the track each listener is playing in Spotify, sent by the
-- Spicetify extension. One row per person (the latest track), so no listening
-- history is kept. Sharing is off until someone turns it on. Additive only.

alter table public.profiles
  add column if not exists share_listening boolean not null default false;

create table if not exists public.now_playing (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  spotify_track_id text not null check (spotify_track_id ~ '^[A-Za-z0-9]{22}$'),
  spotify_album_id text not null check (spotify_album_id ~ '^[A-Za-z0-9]{22}$'),
  track_name       text not null check (char_length(track_name) between 1 and 300),
  artist_name      text not null check (char_length(artist_name) <= 300),
  album_name       text not null check (char_length(album_name) <= 300),
  cover_url        text check (char_length(cover_url) <= 500),
  -- Playing while this is in the future; afterwards, when it last played. It
  -- runs out by itself if Spotify closes without saying so.
  playing_until    timestamptz not null
);
alter table public.now_playing enable row level security;
revoke all on public.now_playing from anon, authenticated;
-- Only the extension API (service role) writes.
grant select on public.now_playing to authenticated;
grant all on public.now_playing to service_role;

-- Accepted friends only, even for public profiles, and only while sharing is
-- on and "hide my activity" is off.
drop policy if exists now_playing_select on public.now_playing;
create policy now_playing_select on public.now_playing for select to authenticated
  using (
    user_id = (select auth.uid())
    or (
      public.are_friends((select auth.uid()), user_id)
      and public.can_view_user((select auth.uid()), user_id)
      and exists (
        select 1 from public.profiles p
        where p.id = user_id and p.share_listening and not p.hide_activity
      )
    )
  );

-- Turning sharing off, or hiding activity, also deletes what was shared.
create schema if not exists private;
create or replace function private.clear_now_playing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.now_playing where user_id = new.id;
  return null;
end;
$$;
revoke all on function private.clear_now_playing() from public;

drop trigger if exists profiles_clear_now_playing on public.profiles;
create trigger profiles_clear_now_playing
  after update of share_listening, hide_activity on public.profiles
  for each row
  when (not new.share_listening or new.hide_activity)
  execute function private.clear_now_playing();
