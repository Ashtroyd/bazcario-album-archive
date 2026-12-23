-- Friend invite links: one reusable link per person. Opening it and agreeing
-- makes the two people friends straight away; the inviter agreed by sharing it.
-- Additive only: existing friendships and their policies are untouched.

create table if not exists public.friend_invites (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  -- 122 random bits, so a link can't be guessed.
  token      text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);

-- Only its owner can see a link. They can make one or delete it, not choose the token.
alter table public.friend_invites enable row level security;
revoke all on public.friend_invites from anon, authenticated;
grant select, delete on public.friend_invites to authenticated;
grant insert (user_id) on public.friend_invites to authenticated;
grant all on public.friend_invites to service_role;

drop policy if exists friend_invites_select on public.friend_invites;
create policy friend_invites_select on public.friend_invites for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists friend_invites_insert on public.friend_invites;
create policy friend_invites_insert on public.friend_invites for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists friend_invites_delete on public.friend_invites;
create policy friend_invites_delete on public.friend_invites for delete to authenticated
  using (user_id = (select auth.uid()));

-- Who a link is from. Signed-out visitors may call it, because the invite page
-- greets people who have no account yet; they get a name and picture only.
create or replace function public.friend_invite_details(invite_token text)
returns table (display_name text, avatar_url text, relation text, inviter_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name, p.avatar_url, r.relation,
         case when r.relation <> 'none' then p.id end
  from public.friend_invites i
  join public.profiles p on p.id = i.user_id
  cross join lateral (
    select case
      when p.id = (select auth.uid()) then 'self'
      when public.are_friends((select auth.uid()), p.id) then 'friends'
      else 'none'
    end as relation
  ) r
  where i.token = invite_token;
$$;
revoke all on function public.friend_invite_details(text) from public;
grant execute on function public.friend_invite_details(text) to anon, authenticated;

-- Makes the caller and the link's owner friends. Returns the owner's id, or
-- null if the link no longer works.
create or replace function public.accept_friend_invite(invite_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  inviter uuid;
begin
  if me is null then
    raise insufficient_privilege using message = 'Sign in to accept an invite';
  end if;

  select i.user_id into inviter from public.friend_invites i where i.token = invite_token;
  if inviter is null or inviter = me then
    return inviter;
  end if;

  -- A request already waiting, in either direction, is accepted.
  update public.friendships f set status = 'accepted'
    where f.status = 'pending'
      and ((f.user_id = me and f.friend_id = inviter) or (f.user_id = inviter and f.friend_id = me));

  if not public.are_friends(me, inviter) then
    insert into public.friendships (user_id, friend_id, status)
      values (inviter, me, 'accepted')
      on conflict (user_id, friend_id) do nothing;
  end if;

  return inviter;
end;
$$;
revoke all on function public.accept_friend_invite(text) from public, anon;
grant execute on function public.accept_friend_invite(text) to authenticated;
