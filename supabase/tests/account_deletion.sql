-- Rollback-only checks with invented people and albums; every change is undone.
begin;
do $$
declare
  leaver uuid := gen_random_uuid();
  friend uuid := gen_random_uuid();
  third  uuid := gen_random_uuid();
  kept   uuid;  -- added by the leaver, scored by everyone
  own    uuid;  -- added by the friend
  t1 uuid; t2 uuid; o1 uuid; o2 uuid;
  leaver_rating uuid; friend_rating uuid; list uuid;
  others text; before_rows text; after_rows text;
  tbl text; n int; score numeric;
begin
  if has_function_privilege('anon', 'public.recalc_overall_rating()', 'execute')
     or has_function_privilege('authenticated', 'public.recalc_overall_rating()', 'execute') then
    raise exception 'App users can call recalc_overall_rating';
  end if;

  -- Signing up creates the profiles.
  insert into auth.users (id, email) values
    (leaver, leaver || '@example.test'), (friend, friend || '@example.test'), (third, third || '@example.test');
  insert into public.friendships (user_id, friend_id, status) values
    (leaver, friend, 'accepted'), (friend, third, 'accepted');
  insert into public.friend_invites (user_id) values (leaver), (friend);

  insert into public.albums (title, artist, created_by) values ('Kept', 'Nobody', leaver) returning id into kept;
  insert into public.tracks (album_id, name, track_order) values (kept, 'One', 1) returning id into t1;
  insert into public.tracks (album_id, name, track_order) values (kept, 'Two', 2) returning id into t2;
  insert into public.albums (title, artist, created_by) values ('Own', 'Nobody', friend) returning id into own;
  insert into public.tracks (album_id, name, track_order) values (own, 'One', 1) returning id into o1;
  insert into public.tracks (album_id, name, track_order) values (own, 'Two', 2) returning id into o2;

  insert into public.track_ratings (track_id, user_id, rating)
    select t, p, 7 from unnest(array[t1, t2, o1, o2]) t, unnest(array[leaver, friend, third]) p;
  select id into leaver_rating from public.ratings where user_id = leaver and album_id = kept;
  select id into friend_rating from public.ratings where user_id = friend and album_id = kept;
  insert into public.track_rating_history (user_id, track_id, rating, scored_at)
    select p, t1, 5, now() - interval '9 days' from unnest(array[leaver, friend]) p;
  insert into public.listens (user_id, album_id) values (leaver, kept), (friend, kept);
  insert into public.album_listening_queue (user_id, album_id) values (friend, kept);
  insert into public.comments (target_type, target_id, user_id, body) values
    ('album', kept, leaver, 'Mine'), ('album', kept, friend, 'Theirs');
  insert into public.album_lists (user_id, title) values (friend, 'List') returning id into list;
  insert into public.album_list_items (list_id, album_id, position) values (list, kept, 1);
  -- The first two go with the leaver; the last is between the people who stay.
  insert into public.reactions (user_id, target_type, target_id, target_owner, emoji) values
    (friend, 'rating', leaver_rating, leaver, '🔥'),
    (leaver, 'rating', friend_rating, friend, '🔥'),
    (third,  'rating', friend_rating, friend, '🔥');

  -- Everything belonging to the people who stay, compared before and after.
  others := format($q$select string_agg(r, E'\n' order by r) from (
    select 'profile ' || x::text from public.profiles x where id in (%1$L, %2$L)
    union all select 'score ' || x::text from public.track_ratings x where user_id in (%1$L, %2$L)
    union all select 'overall ' || x::text from public.ratings x where user_id in (%1$L, %2$L)
    union all select 'history ' || x::text from public.track_rating_history x where user_id in (%1$L, %2$L)
    union all select 'listen ' || x::text from public.listens x where user_id in (%1$L, %2$L)
    union all select 'queue ' || x::text from public.album_listening_queue x where user_id in (%1$L, %2$L)
    union all select 'comment ' || x::text from public.comments x where user_id in (%1$L, %2$L)
    union all select 'list ' || x::text from public.album_lists x where user_id in (%1$L, %2$L)
    union all select 'item ' || x::text from public.album_list_items x where list_id = %3$L
    union all select 'invite ' || x::text from public.friend_invites x where user_id in (%1$L, %2$L)
    union all select 'friends ' || x::text from public.friendships x where user_id = %1$L and friend_id = %2$L
    union all select 'reaction ' || x::text from public.reactions x where user_id = %2$L
    union all select 'album ' || id || title || artist from public.albums where id in (%4$L, %5$L)
    union all select 'track ' || x::text from public.tracks x where album_id in (%4$L, %5$L)
  ) rows(r)$q$, friend, third, list, kept, own);
  execute others into before_rows;

  delete from auth.users where id = leaver;

  execute others into after_rows;
  if after_rows is distinct from before_rows then
    raise exception 'Deleting an account changed other people''s rows';
  end if;
  if not exists (select 1 from public.albums where id = kept and created_by is null) then
    raise exception 'The album should stay, with no adder';
  end if;
  -- Nothing anywhere still mentions the person who left.
  for tbl in select c.relname from pg_class c
             where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
    execute format('select count(*) from public.%I x where x::text like %L', tbl, '%' || leaver || '%') into n;
    if n > 0 then raise exception 'The deleted person still has % row(s) in %', n, tbl; end if;
  end loop;
  if exists (select 1 from public.reactions where target_id = leaver_rating) then
    raise exception 'A reaction outlived the rating it was on';
  end if;

  -- A friend can read and score the kept album, but not edit, claim or delete it.
  perform set_config('request.jwt.claims', json_build_object('sub', friend, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', friend::text, true);
  set local role authenticated;
  if not exists (select 1 from public.albums where id = kept) then raise exception 'Kept album not readable'; end if;
  update public.albums set title = 'Changed' where id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Edited an album with no adder'; end if;
  update public.albums set created_by = friend where id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Claimed an album with no adder'; end if;
  delete from public.albums where id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Deleted an album with no adder'; end if;
  update public.tracks set name = 'Changed' where album_id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Edited its tracks'; end if;
  delete from public.tracks where album_id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Deleted its tracks'; end if;
  begin
    insert into public.tracks (album_id, name, track_order) values (kept, 'Three', 3);
    raise exception 'Added a track to an album with no adder';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.albums (title, artist, created_by) values ('No adder', 'Nobody', null);
    raise exception 'Added an album with no adder';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.albums set created_by = null where id = own;
    raise exception 'Blanked the adder of their own album';
  exception when insufficient_privilege then null;
  end;

  -- The overall rating still follows scoring, clearing one and clearing all.
  update public.track_ratings set rating = 9 where user_id = friend and track_id = t1;
  select overall_rating into score from public.ratings where user_id = friend and album_id = kept;
  if score is distinct from 8 then raise exception 'Overall wrong after scoring: %', score; end if;
  delete from public.track_ratings where user_id = friend and track_id = t2;
  select overall_rating into score from public.ratings where user_id = friend and album_id = kept;
  if score is distinct from 9 then raise exception 'Overall wrong after clearing one: %', score; end if;
  delete from public.track_ratings where user_id = friend and track_id = t1;
  if not exists (select 1 from public.ratings where user_id = friend and album_id = kept and overall_rating is null) then
    raise exception 'Overall should be blank after clearing all';
  end if;

  -- The person who added an album can still delete a track, then the album.
  delete from public.tracks where id = o1;
  get diagnostics n = row_count; if n <> 1 then raise exception 'Could not delete a track'; end if;
  delete from public.albums where id = own;
  get diagnostics n = row_count; if n <> 1 then raise exception 'Could not delete an album'; end if;
  reset role;
  if exists (select 1 from public.track_ratings where track_id in (o1, o2))
     or exists (select 1 from public.ratings where album_id = own) then
    raise exception 'Scores outlived their album';
  end if;

  -- Signed out: can't see or change it.
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  if exists (select 1 from public.albums) then raise exception 'Signed-out visitor can read albums'; end if;
  update public.albums set title = 'Changed' where id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Signed-out visitor edited an album'; end if;
  delete from public.albums where id = kept;
  get diagnostics n = row_count; if n <> 0 then raise exception 'Signed-out visitor deleted an album'; end if;
  reset role;
end;
$$;
rollback;
