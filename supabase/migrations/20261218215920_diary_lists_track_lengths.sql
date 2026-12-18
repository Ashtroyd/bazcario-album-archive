-- Phase 3: track lengths (for a length-weighted album average), a listening
-- diary, and ranked lists. Additive only.

-- Track lengths in milliseconds, filled from Apple Music or Spotify.
alter table public.tracks
  add column if not exists duration_ms integer;
alter table public.tracks
  drop constraint if exists tracks_duration_ms_check,
  add constraint tracks_duration_ms_check
    check (duration_ms is null or (duration_ms > 0 and duration_ms < 36000000));

-- Listening diary: one row per logged listen of an album.
create table if not exists public.listens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  album_id uuid not null references public.albums(id) on delete cascade,
  listened_on date not null default current_date,
  relisten boolean not null default false,
  note text check (note is null or char_length(note) <= 1000),
  -- Your album score when the listen was logged, for a score-history line.
  score numeric(5,2) check (score is null or (score >= 0 and score <= 10)),
  created_at timestamptz not null default now()
);
create index if not exists listens_user_date_idx on public.listens (user_id, listened_on desc);
create index if not exists listens_album_idx on public.listens (album_id);
alter table public.listens enable row level security;
revoke all on public.listens from anon, authenticated;
grant select, insert, update, delete on public.listens to authenticated;
drop policy if exists listens_select on public.listens;
create policy listens_select on public.listens for select to authenticated
  using (public.can_view_user((select auth.uid()), user_id));
drop policy if exists listens_insert on public.listens;
create policy listens_insert on public.listens for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists listens_update on public.listens;
create policy listens_update on public.listens for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists listens_delete on public.listens;
create policy listens_delete on public.listens for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Lists: ordered (ranked) or unordered collections of albums with notes.
create table if not exists public.album_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (description is null or char_length(description) <= 2000),
  ranked boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists album_lists_user_idx on public.album_lists (user_id, updated_at desc);
alter table public.album_lists enable row level security;
revoke all on public.album_lists from anon, authenticated;
grant select, insert, update, delete on public.album_lists to authenticated;
drop policy if exists album_lists_select on public.album_lists;
create policy album_lists_select on public.album_lists for select to authenticated
  using (public.can_view_user((select auth.uid()), user_id));
drop policy if exists album_lists_insert on public.album_lists;
create policy album_lists_insert on public.album_lists for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists album_lists_update on public.album_lists;
create policy album_lists_update on public.album_lists for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists album_lists_delete on public.album_lists;
create policy album_lists_delete on public.album_lists for delete to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.album_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.album_lists(id) on delete cascade,
  album_id uuid not null references public.albums(id) on delete cascade,
  position integer not null check (position >= 1),
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (list_id, album_id)
);
create index if not exists album_list_items_list_idx on public.album_list_items (list_id, position);
create index if not exists album_list_items_album_idx on public.album_list_items (album_id);
alter table public.album_list_items enable row level security;
revoke all on public.album_list_items from anon, authenticated;
grant select, insert, update, delete on public.album_list_items to authenticated;
drop policy if exists album_list_items_select on public.album_list_items;
create policy album_list_items_select on public.album_list_items for select to authenticated
  using (exists (
    select 1 from public.album_lists l
    where l.id = list_id and public.can_view_user((select auth.uid()), l.user_id)
  ));
drop policy if exists album_list_items_insert on public.album_list_items;
create policy album_list_items_insert on public.album_list_items for insert to authenticated
  with check (exists (
    select 1 from public.album_lists l where l.id = list_id and l.user_id = (select auth.uid())
  ));
drop policy if exists album_list_items_update on public.album_list_items;
create policy album_list_items_update on public.album_list_items for update to authenticated
  using (exists (
    select 1 from public.album_lists l where l.id = list_id and l.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.album_lists l where l.id = list_id and l.user_id = (select auth.uid())
  ));
drop policy if exists album_list_items_delete on public.album_list_items;
create policy album_list_items_delete on public.album_list_items for delete to authenticated
  using (exists (
    select 1 from public.album_lists l where l.id = list_id and l.user_id = (select auth.uid())
  ));
