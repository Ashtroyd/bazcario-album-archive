-- Phase 4: emoji reactions on friends' ratings and listens, and a setting to
-- keep your activity out of friends' feeds. Additive only.

-- "Hide my activity": your ratings and listens stay visible on your profile
-- (per your visibility setting) but don't appear in friends' Home feed or
-- notifications.
alter table public.profiles
  add column if not exists hide_activity boolean not null default false;

create table if not exists public.reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  target_type text not null check (target_type in ('rating', 'listen')),
  target_id uuid not null,
  -- Owner of the rating or listen, so their notifications can find it.
  target_owner uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '❤️', '😮', '🤝', '😂', '👀')),
  created_at timestamptz not null default now(),
  unique (user_id, target_type, target_id, emoji)
);
create index if not exists reactions_target_idx on public.reactions (target_type, target_id);
create index if not exists reactions_owner_idx on public.reactions (target_owner, created_at desc);
create index if not exists reactions_user_idx on public.reactions (user_id);
alter table public.reactions enable row level security;
revoke all on public.reactions from anon, authenticated;
grant select, insert, delete on public.reactions to authenticated;

drop policy if exists reactions_select on public.reactions;
create policy reactions_select on public.reactions for select to authenticated
  using (
    user_id = (select auth.uid())
    or target_owner = (select auth.uid())
    or public.can_view_user((select auth.uid()), target_owner)
  );

-- React only to someone else's rating or listen that you can see, and only
-- with the target's real owner.
drop policy if exists reactions_insert on public.reactions;
create policy reactions_insert on public.reactions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and target_owner <> (select auth.uid())
    and public.can_view_user((select auth.uid()), target_owner)
    and (
      (target_type = 'rating' and exists (
        select 1 from public.ratings r where r.id = target_id and r.user_id = target_owner))
      or (target_type = 'listen' and exists (
        select 1 from public.listens l where l.id = target_id and l.user_id = target_owner))
    )
  );

drop policy if exists reactions_delete on public.reactions;
create policy reactions_delete on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- Remove reactions when the rating or listen they point at is deleted.
create schema if not exists private;
create or replace function private.delete_target_reactions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reactions
  where target_type = tg_argv[0] and target_id = old.id;
  return null;
end;
$$;
revoke all on function private.delete_target_reactions() from public;

drop trigger if exists ratings_delete_reactions on public.ratings;
create trigger ratings_delete_reactions after delete on public.ratings
  for each row execute function private.delete_target_reactions('rating');
drop trigger if exists listens_delete_reactions on public.listens;
create trigger listens_delete_reactions after delete on public.listens
  for each row execute function private.delete_target_reactions('listen');
