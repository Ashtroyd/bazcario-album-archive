-- Move artist follows, release checks and single-song search to Apple Music
-- (iTunes Search API) while keeping Spotify as a fallback. Additive only:
-- existing Spotify ids stay, nothing is dropped or rewritten.

-- Followed artists: an Apple Music id, and which source release checks use.
--   spotify      not reviewed yet (keeps using Spotify)
--   apple        confirmed on Apple Music
--   spotify_kept the owner chose to stay on Spotify (no match, or wrong match)
alter table public.followed_artists
  add column if not exists apple_artist_id text,
  add column if not exists source text not null default 'spotify';
alter table public.followed_artists
  alter column spotify_artist_id drop not null;

alter table public.followed_artists
  drop constraint if exists followed_artists_source_check,
  add constraint followed_artists_source_check
    check (source in ('spotify', 'apple', 'spotify_kept')),
  drop constraint if exists followed_artists_apple_id_check,
  add constraint followed_artists_apple_id_check
    check (apple_artist_id is null or apple_artist_id ~ '^[0-9]{1,20}$'),
  drop constraint if exists followed_artists_has_id_check,
  add constraint followed_artists_has_id_check
    check (spotify_artist_id is not null or apple_artist_id is not null),
  drop constraint if exists followed_artists_apple_source_check,
  add constraint followed_artists_apple_source_check
    check (source <> 'apple' or apple_artist_id is not null);

create unique index if not exists followed_artists_user_apple_key
  on public.followed_artists (user_id, apple_artist_id);
create index if not exists followed_artists_apple_idx
  on public.followed_artists (apple_artist_id);

-- Owners can confirm a match or keep an artist on Spotify.
drop policy if exists followed_artists_update on public.followed_artists;
create policy followed_artists_update on public.followed_artists
  for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Cached releases: either source's ids.
alter table public.artist_releases
  add column if not exists apple_artist_id text,
  add column if not exists apple_collection_id text;
alter table public.artist_releases
  alter column spotify_artist_id drop not null,
  alter column spotify_album_id drop not null;
alter table public.artist_releases
  drop constraint if exists artist_releases_has_id_check,
  add constraint artist_releases_has_id_check
    check (spotify_album_id is not null or apple_collection_id is not null);
create unique index if not exists artist_releases_apple_collection_key
  on public.artist_releases (apple_collection_id);
create index if not exists artist_releases_apple_artist_idx
  on public.artist_releases (apple_artist_id);

-- Standalone songs: found through Apple Music search, or Spotify (extension).
alter table public.songs
  add column if not exists apple_track_id text,
  add column if not exists apple_url text;
alter table public.songs
  alter column spotify_track_id drop not null;
alter table public.songs
  drop constraint if exists songs_apple_track_id_check,
  add constraint songs_apple_track_id_check
    check (apple_track_id is null or apple_track_id ~ '^[0-9]{1,20}$'),
  drop constraint if exists songs_has_id_check,
  add constraint songs_has_id_check
    check (spotify_track_id is not null or apple_track_id is not null),
  drop constraint if exists songs_apple_url_check,
  add constraint songs_apple_url_check
    check (apple_url is null or apple_url like 'https://music.apple.com/%');
create unique index if not exists songs_apple_track_id_key
  on public.songs (apple_track_id);
