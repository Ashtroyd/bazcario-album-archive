-- Rollback-only checks: existing rows are fixtures; every change is undone.
begin;
do $$
declare
  inviter uuid;
  guest uuid;
  link text;
  seen record;
begin
  select id into inviter from public.profiles order by id limit 1;
  select id into guest from public.profiles where id <> inviter order by id limit 1;
  if guest is null then raise exception 'Requires two people'; end if;
  if has_table_privilege('anon', 'public.friend_invites', 'select')
     or has_table_privilege('authenticated', 'public.friend_invites', 'update')
     or has_column_privilege('authenticated', 'public.friend_invites', 'token', 'insert')
     or has_function_privilege('anon', 'public.accept_friend_invite(text)', 'execute') then
    raise exception 'Unexpected friend_invites privileges';
  end if;

  delete from public.friend_invites where user_id in (inviter, guest);
  delete from public.friendships where inviter in (user_id, friend_id) and guest in (user_id, friend_id);

  -- The inviter makes a link, but not one for somebody else.
  perform set_config('request.jwt.claims', json_build_object('sub', inviter, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', inviter::text, true);
  set local role authenticated;
  insert into public.friend_invites (user_id) values (inviter) returning token into link;
  begin
    insert into public.friend_invites (user_id) values (guest);
    raise exception 'Made a link for somebody else';
  exception when insufficient_privilege then null;
  end;
  select * into seen from public.friend_invite_details(link);
  if seen.relation <> 'self' then raise exception 'Own link not recognised'; end if;
  perform public.accept_friend_invite(link);
  if exists (select 1 from public.friendships where user_id = friend_id) then raise exception 'Befriended themselves'; end if;

  -- Signed out: a name, but no id.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  select * into seen from public.friend_invite_details(link);
  if seen.relation <> 'none' or seen.inviter_id is not null then raise exception 'Signed-out visitor sees too much'; end if;

  -- The guest can't read the link table, but can use the link, more than once.
  perform set_config('request.jwt.claims', json_build_object('sub', guest, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', guest::text, true);
  set local role authenticated;
  if exists (select 1 from public.friend_invites) then raise exception 'Guest can read links'; end if;
  if public.accept_friend_invite('nope') is not null then raise exception 'Made-up link accepted'; end if;
  if public.accept_friend_invite(link) is distinct from inviter then raise exception 'Link not accepted'; end if;
  perform public.accept_friend_invite(link);
  if (select count(*) from public.friendships where status = 'accepted' and inviter in (user_id, friend_id)) <> 1 then
    raise exception 'Expected exactly one friendship';
  end if;

  -- A request the guest had already sent is accepted, not duplicated.
  delete from public.friendships where inviter in (user_id, friend_id);
  insert into public.friendships (user_id, friend_id) values (guest, inviter);
  perform public.accept_friend_invite(link);
  if (select string_agg(status::text, ',') from public.friendships where inviter in (user_id, friend_id)) <> 'accepted' then
    raise exception 'Waiting request not accepted';
  end if;
  reset role;
end;
$$;
rollback;
