-- Rollback-only checks: existing users are fixtures; every change is undone.
begin;
do $$
declare
  owner_id uuid;
  friend_id uuid;
  stranger_id uuid;
begin
  select f.user_id, f.friend_id into owner_id, friend_id
    from public.friendships f where f.status = 'accepted' limit 1;
  select p.id into stranger_id from public.profiles p
    where p.id not in (owner_id, friend_id)
      and not public.are_friends(p.id, owner_id) limit 1;
  if owner_id is null or stranger_id is null then
    raise exception 'Requires one accepted friendship and one other user';
  end if;
  if has_table_privilege('anon', 'public.now_playing', 'select')
     or has_table_privilege('authenticated', 'public.now_playing', 'insert')
     or has_table_privilege('authenticated', 'public.now_playing', 'update') then
    raise exception 'Unexpected now_playing privileges';
  end if;

  update public.profiles set share_listening = true, hide_activity = false, visibility = 'public' where id = owner_id;
  insert into public.now_playing (user_id, spotify_track_id, spotify_album_id, track_name, artist_name, album_name, playing_until)
    values (owner_id, repeat('a', 22), repeat('b', 22), 'Track', 'Artist', 'Album', now() + interval '3 minutes')
    on conflict (user_id) do update set track_name = excluded.track_name;

  perform set_config('request.jwt.claims', json_build_object('sub', friend_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', friend_id::text, true);
  set local role authenticated;
  if not exists (select 1 from public.now_playing where user_id = owner_id) then
    raise exception 'A friend could not see a shared track';
  end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', stranger_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', stranger_id::text, true);
  set local role authenticated;
  if exists (select 1 from public.now_playing where user_id = owner_id) then
    raise exception 'A public profile leaked listening to a stranger';
  end if;
  reset role;

  -- A private profile hides it from friends too.
  update public.profiles set visibility = 'private' where id = owner_id;
  perform set_config('request.jwt.claims', json_build_object('sub', friend_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', friend_id::text, true);
  set local role authenticated;
  if exists (select 1 from public.now_playing where user_id = owner_id) then
    raise exception 'A private profile leaked listening to a friend';
  end if;
  reset role;

  -- Hiding activity, or turning sharing off, deletes the row; other edits don't.
  update public.profiles set visibility = 'friends' where id = owner_id;
  if not exists (select 1 from public.now_playing where user_id = owner_id) then
    raise exception 'An unrelated profile edit cleared the row';
  end if;
  update public.profiles set hide_activity = true where id = owner_id;
  if exists (select 1 from public.now_playing where user_id = owner_id) then
    raise exception 'Hiding activity kept the row';
  end if;

  -- The policy holds even if a row arrives while sharing is off.
  update public.profiles set share_listening = false, hide_activity = false where id = owner_id;
  insert into public.now_playing (user_id, spotify_track_id, spotify_album_id, track_name, artist_name, album_name, playing_until)
    values (owner_id, repeat('a', 22), repeat('b', 22), 'Track', 'Artist', 'Album', now());
  set local role authenticated;
  if exists (select 1 from public.now_playing where user_id = owner_id) then
    raise exception 'Listening leaked while sharing was off';
  end if;
  reset role;
end $$;
rollback;
