-- Rollback-only checks with invented people and albums; every change is undone.
-- The numbers are the database checks in the feature's brief.
begin;
-- Become one of the invented people, as the API does. Null is signed out.
create function pg_temp.act_as(person uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', person, 'role', case when person is null then 'anon' else 'authenticated' end)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(person::text, ''), true);
  perform set_config('role', case when person is null then 'anon' else 'authenticated' end, true);
end;
$$;
-- Fails unless the statement is refused with this message or error code.
create function pg_temp.refused(statement text, expected text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if expected not in (sqlerrm, sqlstate) then raise exception '% gave % %, not %', statement, sqlstate, sqlerrm, expected; end if;
    return;
  end;
  raise exception 'Not refused: %', statement;
end;
$$;
create function pg_temp.is(got anyelement, wanted anyelement, what text) returns void language plpgsql as $$
begin
  if got is distinct from wanted then raise exception '%: got %, wanted %', what, got, wanted; end if;
end;
$$;
-- What the current person can read of somebody's on an album: scores, album
-- rating, listens, and comments on the album, its tracks and any rating of it.
create function pg_temp.reads(owner uuid, album uuid) returns text language sql as $$
  select concat_ws(' ',
    (select count(*) from public.track_ratings r join public.tracks t on t.id = r.track_id where r.user_id = owner and t.album_id = album),
    (select count(*) from public.ratings r where r.user_id = owner and r.album_id = album),
    (select count(*) from public.listens l where l.user_id = owner and l.album_id = album),
    (select count(*) from public.comments c where c.user_id = owner and c.target_type = 'album' and c.target_id = album),
    (select count(*) from public.comments c join public.tracks t on t.id = c.target_id where c.user_id = owner and c.target_type = 'track' and t.album_id = album),
    (select count(*) from public.comments c where c.user_id = owner and c.target_type = 'rating' and c.body = 'on rating ' || album));
$$;
-- One field of the current person's view of a pairing.
create function pg_temp.view(pairing uuid, field text) returns text language sql as $$
  select to_jsonb(m) ->> field from public.my_rate_together() m where m.id = pairing;
$$;
create function pg_temp.score(track uuid, person uuid) returns void language sql as $$
  insert into public.track_ratings (track_id, user_id, rating) values (track, person, 8)
    on conflict (track_id, user_id) do update set rating = 9;
$$;

do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
  dan uuid := gen_random_uuid(); stranger uuid := gen_random_uuid();
  crowd uuid[] := array(select gen_random_uuid() from generate_series(1, 11));
  album uuid[]; t uuid[]; -- three tracks an album: album n has tracks 3n-2 to 3n
  nothing constant text := '0 0 0 0 0 0';
  p uuid; p2 uuid; who uuid; fn text; tbl text; one uuid;
  all_before text; all_after text; before_news text;
  ratings_now constant text := 'select md5(coalesce((select string_agg(r::text, E''\n'' order by r.id) from public.ratings r), '''') || coalesce((select string_agg(r::text, E''\n'' order by r.id) from public.track_ratings r), ''''))';
begin
  -- Only the functions reach the tables, and signed-out visitors reach nothing.
  foreach fn in array array['public.my_rate_together(uuid)', 'public.invite_to_rate_together(uuid,uuid)', 'public.accept_rate_together(uuid)', 'public.decline_rate_together(uuid)', 'public.cancel_rate_together(uuid)', 'public.leave_rate_together(uuid)'] loop
    if has_function_privilege('anon', fn, 'execute') then raise exception 'Signed-out visitors can call %', fn; end if;
  end loop;
  foreach fn in array array['private.settle_rate_together(uuid,uuid)', 'private.end_rate_together(uuid,uuid)', 'private.has_finished(uuid,uuid)'] loop
    if has_function_privilege('authenticated', fn, 'execute') then raise exception 'People can call %', fn; end if;
  end loop;
  foreach tbl in array array['private.rate_together', 'private.rate_together_hidden', 'private.rate_together_removed', 'private.rate_together_log'] loop
    if has_any_column_privilege('authenticated', tbl, 'select, insert, update') or has_table_privilege('authenticated', tbl, 'delete, truncate')
       or has_any_column_privilege('anon', tbl, 'select, insert, update') or has_table_privilege('anon', tbl, 'delete, truncate') then
      raise exception 'Unexpected privileges on %', tbl;
    end if;
    if not (select relrowsecurity from pg_class where oid = tbl::regclass) then raise exception 'No row level security on %', tbl; end if;
  end loop;

  -- Four friends of each other, except dan and bob, and a stranger. Bob added the albums.
  insert into auth.users (id, email) select u, u || '@example.test' from unnest(array[ann, bob, cat, dan, stranger] || crowd) u;
  insert into public.friendships (user_id, friend_id, status) values
    (ann, bob, 'accepted'), (cat, ann, 'accepted'), (bob, cat, 'accepted'), (ann, dan, 'accepted'), (cat, dan, 'accepted'), (ann, stranger, 'pending');
  insert into public.friendships (user_id, friend_id, status) select ann, u, 'accepted' from unnest(crowd) u;
  for i in 1..6 loop
    insert into public.albums (title, artist, created_by) values ('Album ' || i, 'Nobody', bob) returning id into one;
    album := album || one;
    for j in 1..3 loop
      insert into public.tracks (album_id, name, track_order) values (one, 'Track ' || j, j) returning id into p;
      t := t || p;
    end loop;
    -- Ann and bob have each scored track 1, listened and commented everywhere.
    foreach who in array array[ann, bob, cat] loop
      insert into public.track_ratings (track_id, user_id, rating, notes) values (t[3 * i - 2], who, 7, 'note');
      insert into public.listens (user_id, album_id, score, note) values (who, one, 7, 'note');
      insert into public.comments (target_type, target_id, user_id, body) values ('album', one, who, 'x'), ('track', t[3 * i - 2], who, 'x');
    end loop;
    insert into public.comments (target_type, target_id, user_id, body)
      select 'rating', r.id, u, 'on rating ' || one from public.ratings r, unnest(array[ann, bob]) u where r.album_id = one and r.user_id = cat;
  end loop;
  execute ratings_now into all_before;

  -- 9. Refused invites, each with a code; none leaves anything behind.
  perform pg_temp.act_as(null);
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[1], bob), '42501');
  perform pg_temp.refused('select * from public.my_rate_together()', '42501');
  perform pg_temp.act_as(ann);
  foreach who in array array[stranger, ann, gen_random_uuid()] loop
    perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[1], who), 'not_friends');
  end loop;
  perform pg_temp.refused(format('select public.invite_to_rate_together(null, %L)', bob), 'bad_request');
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', gen_random_uuid(), bob), 'no_album');
  perform pg_temp.refused('select * from private.rate_together', '42501');
  perform pg_temp.refused('select * from private.hidden_albums()', '42501');
  reset role;
  insert into public.albums (title, artist, created_by) values ('Empty', 'Nobody', bob) returning id into one;
  perform pg_temp.act_as(ann);
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', one, bob), 'no_tracks');
  if exists (select 1 from public.my_rate_together()) then raise exception 'A refused invite left something behind'; end if;

  -- 1. Waiting: nobody's view changes. Asking twice is one invite.
  p := public.invite_to_rate_together(album[1], bob);
  perform pg_temp.is(public.invite_to_rate_together(album[1], bob), p, 'Asking again');
  perform pg_temp.is(pg_temp.reads(bob, album[1]), '1 1 1 1 1 1', 'Inviter while waiting');
  perform pg_temp.is(pg_temp.view(p, 'status') || pg_temp.view(p, 'i_invited') || pg_temp.view(p, 'already_scored'), 'pendingtruetrue', 'Inviter''s invite');
  perform pg_temp.is(pg_temp.view(p, 'news_at'), null, 'Inviter''s own news');
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'no_invite'); -- 9. their own
  perform pg_temp.is(public.decline_rate_together(p), false, 'Declining their own');
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.reads(ann, album[1]), '1 1 1 1 1 1', 'Friend while waiting');
  if pg_temp.view(p, 'news_at') is null then raise exception 'No news of the invite'; end if;
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[1], ann), 'they_invited_you');
  perform pg_temp.is(public.cancel_rate_together(p), false, 'Cancelling somebody else''s');
  -- 9. Outsiders, friends of both or not, see nothing and change nothing.
  foreach who in array array[cat, stranger] loop
    perform pg_temp.act_as(who);
    if exists (select 1 from public.my_rate_together()) or exists (select 1 from public.my_rate_together(album[1])) then raise exception 'An outsider sees a pairing'; end if;
    perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'no_invite');
    perform pg_temp.refused(format('select public.accept_rate_together(%L)', gen_random_uuid()), 'no_invite');
    perform pg_temp.is(public.decline_rate_together(p) or public.cancel_rate_together(p), false, 'Outsider declining');
    perform public.leave_rate_together(p);
  end loop;

  -- 1. Cancelled, sent again, declined: still no change, and only the friend may ask now.
  perform pg_temp.act_as(ann);
  perform pg_temp.is(public.cancel_rate_together(p), true, 'Cancelling');
  p := public.invite_to_rate_together(album[1], bob);
  perform pg_temp.act_as(bob);
  perform pg_temp.is(public.decline_rate_together(p), true, 'Declining');
  perform pg_temp.is(pg_temp.view(p, 'status'), null, 'Decliner''s list');
  perform pg_temp.is(pg_temp.reads(ann, album[1]), '1 1 1 1 1 1', 'Friend after declining');
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'no_invite');
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.view(p, 'status'), 'declined', 'Inviter after declining');
  if pg_temp.view(p, 'news_at') is null then raise exception 'No news of the decline'; end if;
  perform pg_temp.is(pg_temp.reads(bob, album[1]), '1 1 1 1 1 1', 'Inviter after declining');
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[1], bob), 'declined');
  perform pg_temp.act_as(bob);
  p2 := public.invite_to_rate_together(album[1], ann);
  perform pg_temp.act_as(ann);
  perform pg_temp.is((select count(*)::int from public.my_rate_together(album[1])), 1, 'The old decline makes way');
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[1], bob), 'they_invited_you');

  -- 2. Accepted: hidden both ways, everything by either person; own rows still read.
  perform public.accept_rate_together(p2);
  perform public.accept_rate_together(p2); -- a second tap
  p := p2;
  perform pg_temp.is(pg_temp.reads(bob, album[1]), nothing, 'Ann after accepting');
  perform pg_temp.is(pg_temp.reads(ann, album[1]), '1 1 1 1 1 1', 'Ann''s own');
  perform pg_temp.is(pg_temp.reads(bob, album[2]), '1 1 1 1 1 1', 'Another album');
  perform pg_temp.is(pg_temp.reads(cat, album[1]), '1 1 1 1 1 0', 'Another friend');
  if exists (select 1 from public.comments c where c.target_id = (select id from public.ratings where album_id = album[1] and user_id = bob)) then raise exception 'Comments on a hidden rating show'; end if;
  perform pg_temp.is(pg_temp.view(p, 'status') || pg_temp.view(p, 'other_finished') || pg_temp.view(p, 'hidden'), 'scoringfalsetrue', 'Ann''s view');
  perform pg_temp.is(pg_temp.view(p, 'news_at'), null, 'News of her own acceptance');
  -- Saving own rows with "returning" and "on conflict" still works.
  insert into public.track_ratings (track_id, user_id, rating) values (t[1], ann, 6) on conflict (track_id, user_id) do update set rating = 6 returning id into one;
  insert into public.ratings (album_id, user_id, notes) values (album[1], ann, 'mine') on conflict (album_id, user_id) do update set notes = 'mine' returning id into one;
  insert into public.listens (user_id, album_id) values (ann, album[1]) returning id into one;
  delete from public.listens where id = one;
  insert into public.comments (target_type, target_id, user_id, body) values ('track', t[2], ann, 'new') returning id into one;
  perform pg_temp.refused(format('insert into public.reactions (user_id, target_type, target_id, target_owner, emoji) values (%L, %L, %L, %L, %L)', ann, 'rating', gen_random_uuid(), bob, '🔥'), '42501');
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.reads(ann, album[1]), nothing, 'Bob after acceptance');
  perform pg_temp.is(pg_temp.reads(bob, album[1]), '1 1 1 1 1 1', 'Bob''s own');
  if pg_temp.view(p, 'news_at') is null then raise exception 'No news of the acceptance'; end if;
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[1], ann), 'already_paired');
  -- Bob added the album. Moving the track elsewhere, or removing it, shows nothing.
  perform pg_temp.refused(format('update public.tracks set album_id = %L, track_order = 9 where id = %L', album[2], t[1]), '42501');
  perform pg_temp.refused(format('update public.tracks set id = gen_random_uuid() where id = %L', t[2]), '42501');
  update public.tracks set name = 'Renamed' where id = t[2];
  delete from public.tracks where id = t[2];
  if exists (select 1 from public.comments where target_id = t[2]) then raise exception 'Removing a track showed the comments on it'; end if;
  perform pg_temp.act_as(cat);
  perform pg_temp.is(pg_temp.reads(ann, album[1]) || pg_temp.reads(bob, album[1]), '1 1 1 1 1 11 1 1 1 1 1', 'A third friend');
  if not exists (select 1 from public.comments where target_id = t[2]) then raise exception 'A third friend lost a comment'; end if;

  -- 3 and 4. One finished is still hidden both ways; the last score shows both.
  perform pg_temp.act_as(ann);
  perform pg_temp.score(t[3], ann);
  perform pg_temp.is(pg_temp.reads(bob, album[1]), nothing, 'Ann, finished first');
  perform pg_temp.is(pg_temp.view(p, 'my_finished') || pg_temp.view(p, 'other_finished'), 'truefalse', 'Ann''s progress');
  perform pg_temp.is(pg_temp.view(p, 'news_at'), null, 'News of her own finish');
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.reads(ann, album[1]), nothing, 'Bob, still scoring');
  perform pg_temp.is(pg_temp.view(p, 'other_finished'), 'true', 'Bob told ann finished');
  before_news := pg_temp.view(p, 'news_at');
  -- Clearing goes back to still scoring; finishing again isn't news again.
  perform pg_temp.act_as(ann);
  delete from public.track_ratings where track_id = t[3] and user_id = ann;
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.view(p, 'other_finished'), 'false', 'Ann cleared a score');
  if pg_temp.view(p, 'news_at') = before_news then raise exception 'The time gives away that she had finished'; end if;
  perform pg_temp.act_as(ann);
  perform pg_temp.score(t[3], ann);
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.view(p, 'news_at'), before_news, 'Finishing again');
  -- An added track must be scored by both.
  insert into public.tracks (album_id, name, track_order) values (album[1], 'Bonus', 4) returning id into one;
  perform pg_temp.is(pg_temp.view(p, 'other_finished'), 'false', 'A track was added');
  perform pg_temp.score(t[3], bob);
  perform pg_temp.score(one, bob);
  perform pg_temp.is(pg_temp.reads(ann, album[1]), nothing, 'Bob finished, ann has the new track');
  -- The extension saves with the service role, where nobody is signed in.
  reset role;
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  set local role service_role;
  perform pg_temp.score(one, ann);
  reset role;
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(bob, album[1]), '3 1 1 1 1 1', 'Ann after the reveal');
  perform pg_temp.is(pg_temp.view(p, 'status') || pg_temp.view(p, 'hidden'), 'revealedfalse', 'Ann''s reveal');
  perform pg_temp.is(pg_temp.view(p, 'news_at'), null, 'The last finisher''s news');
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.reads(ann, album[1]), '3 1 1 1 1 1', 'Bob after the reveal');
  if pg_temp.view(p, 'news_at') is null then raise exception 'No news of the reveal'; end if;

  -- 5. Nothing hides it again: a cleared score, a new track, or trying to leave.
  delete from public.track_ratings where track_id = one and user_id = bob;
  insert into public.tracks (album_id, name, track_order) values (album[1], 'Another', 5);
  perform public.leave_rate_together(p);
  perform pg_temp.is(pg_temp.reads(ann, album[1]) || pg_temp.view(p, 'status'), '3 1 1 1 1 1revealed', 'After the reveal');
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(bob, album[1]), '2 1 1 1 1 1', 'Ann sees current scores');

  -- 6. Album 2: ann finishes and leaves. She reads at once; bob only when he has finished.
  p := public.invite_to_rate_together(album[2], bob);
  perform pg_temp.act_as(bob); perform public.accept_rate_together(p);
  perform pg_temp.act_as(ann);
  perform pg_temp.score(t[5], ann); perform pg_temp.score(t[6], ann);
  perform pg_temp.is(pg_temp.reads(bob, album[2]), nothing, 'Before leaving');
  perform public.leave_rate_together(p);
  perform pg_temp.is(pg_temp.reads(bob, album[2]), '1 1 1 1 1 1', 'A finished leaver');
  perform pg_temp.is(pg_temp.view(p, 'left_by') || coalesce(pg_temp.view(p, 'news_at'), ''), 'me', 'The leaver''s view');
  delete from public.track_ratings where track_id = t[5] and user_id = ann;
  perform pg_temp.is(pg_temp.reads(bob, album[2]), '1 1 1 1 1 1', 'Once earned, stored');
  perform pg_temp.act_as(bob);
  perform pg_temp.is(pg_temp.reads(ann, album[2]), nothing, 'An unfinished person who was left');
  perform pg_temp.is(pg_temp.view(p, 'left_by') || pg_temp.view(p, 'hidden') || coalesce(pg_temp.view(p, 'other_finished'), ''), 'themtrue', 'The other''s view');
  if pg_temp.view(p, 'news_at') is null then raise exception 'No news of leaving'; end if;
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[2], ann), 'already_paired');
  perform pg_temp.score(t[5], bob);
  perform pg_temp.is(pg_temp.reads(ann, album[2]), nothing, 'One track to go');
  perform pg_temp.score(t[6], bob);
  perform pg_temp.is(pg_temp.reads(ann, album[2]), '2 1 1 1 1 1', 'Earned by finishing');

  -- 7. Album 3: unfriending counts as leaving. Public profiles, signing out and
  -- becoming friends again don't get round it. A waiting invite is cancelled.
  p := public.invite_to_rate_together(album[3], ann);
  p2 := public.invite_to_rate_together(album[4], ann);
  perform pg_temp.act_as(ann); perform public.accept_rate_together(p);
  delete from public.friendships where user_id = ann and friend_id = bob;
  perform pg_temp.is((select count(*)::int from public.my_rate_together()), 0, 'Pairings with someone who isn''t a friend');
  reset role;
  update public.profiles set visibility = 'public' where id = bob;
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(bob, album[3]), nothing, 'Public after unfriending');
  perform pg_temp.is(pg_temp.reads(bob, album[2]), '3 1 1 1 1 1', 'Earned before unfriending');
  perform pg_temp.is(pg_temp.view(p, 'status') || pg_temp.view(p, 'is_friend') || pg_temp.view(p, 'hidden') || coalesce(pg_temp.view(p, 'left_by'), ''), 'leftfalsetrue', 'View after unfriending');
  perform pg_temp.is(pg_temp.view(p, 'news_at'), null, 'Unfriending isn''t announced');
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p2), 'no_invite');
  perform pg_temp.act_as(null);
  perform pg_temp.is((select count(*)::int from public.track_ratings where user_id = bob and track_id = t[7]), 0, 'Signed out');
  perform pg_temp.is((select count(*)::int from public.ratings where user_id = bob and album_id = album[3]), 0, 'Signed out, album');
  perform pg_temp.is((select count(*)::int from public.track_ratings where user_id = bob and track_id = t[4]), 1, 'Signed out, not hidden');
  reset role;
  insert into public.friendships (user_id, friend_id, status) values (bob, ann, 'accepted');
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(bob, album[3]), nothing, 'Friends again');
  perform pg_temp.is(pg_temp.view(p2, 'status'), null, 'The waiting invite');
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[3], bob), 'already_paired');
  perform pg_temp.score(t[8], ann); perform pg_temp.score(t[9], ann);
  perform pg_temp.is(pg_temp.reads(bob, album[3]), '1 1 1 1 1 1', 'Friends again, finished');
  reset role;
  update public.profiles set visibility = 'friends' where id = bob;

  -- 8. Private: no inviting, being invited or accepting, and neither status nor scores.
  perform pg_temp.act_as(ann);
  p := public.invite_to_rate_together(album[4], bob);
  reset role; update public.profiles set visibility = 'private' where id = ann;
  perform pg_temp.act_as(ann);
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[4], cat), 'you_are_private');
  perform pg_temp.act_as(cat);
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[4], ann), 'friend_is_private');
  perform pg_temp.act_as(bob);
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'friend_is_private');
  reset role; update public.profiles set visibility = case when id = bob then 'private' else 'friends' end::public.visibility where id in (ann, bob);
  perform pg_temp.act_as(bob);
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'you_are_private');
  reset role; update public.profiles set visibility = 'friends' where id = bob;
  perform pg_temp.act_as(bob); perform public.accept_rate_together(p);
  perform pg_temp.score(t[11], bob); perform pg_temp.score(t[12], bob);
  reset role; update public.profiles set visibility = 'private' where id = bob;
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(bob, album[4]), nothing, 'Private midway');
  select md5((to_jsonb(m) - 'my_finished')::text) into all_after from public.my_rate_together(album[4]) m;
  perform pg_temp.is(pg_temp.view(p, 'status') || coalesce(pg_temp.view(p, 'other_finished'), '') || coalesce(pg_temp.view(p, 'hidden'), '') || coalesce(pg_temp.view(p, 'news_at'), ''), 'private', 'Status of a Private person');
  perform pg_temp.score(t[11], ann); perform pg_temp.score(t[12], ann);
  perform pg_temp.is(left(pg_temp.reads(bob, album[4]), 9), left(nothing, 9), 'Private after the reveal');
  perform pg_temp.is((select md5((to_jsonb(m) - 'my_finished')::text) from public.my_rate_together(album[4]) m), all_after, 'The reveal shows on a Private person''s row');
  reset role; update public.profiles set visibility = 'friends' where id = bob;
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(bob, album[4]) || pg_temp.view(p, 'status'), '3 1 1 1 1 1revealed', 'No longer Private');

  -- Both finished: the invite goes, and another can't be sent.
  perform pg_temp.act_as(cat);
  p := public.invite_to_rate_together(album[4], ann);
  perform pg_temp.score(t[11], cat); perform pg_temp.score(t[12], cat);
  perform pg_temp.act_as(ann);
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'no_invite');
  perform pg_temp.is(pg_temp.reads(cat, album[4]), '3 1 1 1 1 0', 'Refused acceptance hides nothing');
  perform pg_temp.act_as(bob);
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[4], cat), 'both_finished');

  -- Removing the last unscored track finishes both. Pairings are independent.
  perform pg_temp.act_as(ann);
  p := public.invite_to_rate_together(album[5], bob);
  p2 := public.invite_to_rate_together(album[5], cat);
  perform pg_temp.act_as(cat); perform public.accept_rate_together(p2);
  perform pg_temp.act_as(bob); perform public.accept_rate_together(p);
  perform pg_temp.score(t[14], bob);
  perform pg_temp.act_as(ann); perform pg_temp.score(t[14], ann);
  perform pg_temp.is(pg_temp.reads(bob, album[5]), nothing, 'Before the track goes');
  perform pg_temp.act_as(bob); delete from public.tracks where id = t[15];
  perform pg_temp.is(pg_temp.reads(ann, album[5]) || pg_temp.view(p, 'status'), '2 1 1 1 1 1revealed', 'After the track goes');
  perform pg_temp.act_as(ann);
  perform pg_temp.is(pg_temp.reads(cat, album[5]) || pg_temp.view(p2, 'status'), nothing || 'scoring', 'The other pairing');

  -- Ten invites a day, counting cancelled ones, and none for refused or repeated ones.
  reset role; delete from private.rate_together_log where inviter_id = ann;
  perform pg_temp.act_as(ann);
  for i in 1..10 loop p := public.invite_to_rate_together(album[6], crowd[i]); end loop;
  perform public.cancel_rate_together(p);
  perform pg_temp.is(public.invite_to_rate_together(album[6], crowd[1]) is not null, true, 'Repeating one at the limit');
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album[6], crowd[11]), 'daily_limit');
  perform pg_temp.is((select count(*)::int from public.my_rate_together(album[6])), 9, 'Invites after the limit');
  reset role; update private.rate_together_log set sent_at = now() - interval '24 hours' where inviter_id = ann;
  perform pg_temp.act_as(ann);
  p := public.invite_to_rate_together(album[6], bob);

  -- Deleting the album: the pairing goes, and comments left behind stay hidden.
  perform pg_temp.act_as(bob); perform public.accept_rate_together(p);
  delete from public.albums where id = album[6];
  if exists (select 1 from public.comments where user_id = ann and target_id in (album[6], t[16])) then raise exception 'Deleting the album showed the comments on it'; end if;
  perform pg_temp.is(pg_temp.view(p, 'status'), null, 'Pairing on a deleted album');
  reset role;
  if exists (select 1 from private.rate_together where album_id = album[6]) or exists (select 1 from private.rate_together_hidden where album_id = album[6]) then raise exception 'A pairing outlived its album'; end if;

  -- Deleting a person, midway: theirs goes and the other person's scores don't change.
  select md5(string_agg(r::text, '' order by r.id)) into all_before from public.track_ratings r where r.user_id = cat;
  delete from auth.users where id = ann;
  if exists (select 1 from private.rate_together where ann in (inviter_id, invitee_id)) or exists (select 1 from private.rate_together_hidden where ann in (viewer_id, owner_id))
     or exists (select 1 from private.rate_together_removed where ann in (viewer_id, owner_id)) or exists (select 1 from private.rate_together_log where inviter_id = ann) then
    raise exception 'A pairing outlived a person';
  end if;
  perform pg_temp.is((select md5(string_agg(r::text, '' order by r.id)) from public.track_ratings r where r.user_id = cat), all_before, 'The other person''s scores');

  -- 10. Inviting, accepting and leaving change no rating, not even its hidden columns.
  execute 'select md5(string_agg(r.xmin::text || r.ctid::text || r::text, E''\n'' order by r.id)) from public.track_ratings r' into all_before;
  execute ratings_now into before_news;
  perform pg_temp.act_as(bob); p := public.invite_to_rate_together(album[3], cat);
  perform pg_temp.act_as(cat); perform public.accept_rate_together(p); perform public.leave_rate_together(p);
  reset role;
  execute 'select md5(string_agg(r.xmin::text || r.ctid::text || r::text, E''\n'' order by r.id)) from public.track_ratings r' into all_after;
  perform pg_temp.is(all_after, all_before, 'Track scores');
  execute ratings_now into all_after;
  perform pg_temp.is(all_after, before_news, 'Album ratings');
end;
$$;

-- Helpers for the checks below: new people who are all friends, an album with
-- this many tracks, and scoring its first few.
create function pg_temp.friends(people uuid[]) returns void language sql as $$
  insert into auth.users (id, email) select u, u || '@example.test' from unnest(people) u;
  insert into public.friendships (user_id, friend_id, status) select a, b, 'accepted' from unnest(people) a, unnest(people) b where a < b;
$$;
create function pg_temp.album(adder uuid, track_count int) returns uuid language plpgsql as $$
declare made uuid;
begin
  insert into public.albums (title, artist, created_by) values ('Album', 'Nobody', adder) returning id into made;
  insert into public.tracks (album_id, name, track_order) select made, 'Track ' || n, n from generate_series(1, track_count) n;
  return made;
end;
$$;
create function pg_temp.score_first(person uuid, album uuid, how_many int) returns void language plpgsql as $$
declare track uuid;
begin
  for track in select id from public.tracks where album_id = album and track_order <= how_many loop
    perform pg_temp.score(track, person);
  end loop;
end;
$$;

-- Comments on a rating stay hidden when the rating is moved, deleted and put
-- back, given another id, or goes with its album.
do $$
declare
  dee uuid := gen_random_uuid(); eve uuid := gen_random_uuid(); fay uuid := gen_random_uuid();
  album uuid; elsewhere uuid; third uuid; dees uuid; fays uuid; p uuid;
  seen constant text := 'select count(*)::int from public.comments where user_id = %L and target_type = ''rating''';
  n int;
begin
  perform pg_temp.friends(array[dee, eve, fay]);
  album := pg_temp.album(dee, 2); elsewhere := pg_temp.album(dee, 1); third := pg_temp.album(dee, 1);
  insert into public.ratings (album_id, user_id) values (album, dee) returning id into dees;
  insert into public.ratings (album_id, user_id) values (album, fay) returning id into fays;
  perform pg_temp.score_first(eve, album, 1);
  perform pg_temp.act_as(eve);
  insert into public.comments (target_type, target_id, user_id, body) values ('rating', dees, eve, 'secret'), ('rating', fays, eve, 'secret');
  perform pg_temp.act_as(dee);
  execute format(seen, eve) into n; perform pg_temp.is(n, 2, 'Comments before pairing');
  p := public.invite_to_rate_together(album, eve);
  perform pg_temp.act_as(eve); perform public.accept_rate_together(p);
  perform pg_temp.act_as(dee);
  execute format(seen, eve) into n; perform pg_temp.is(n, 0, 'Comments while hidden');

  update public.ratings set album_id = elsewhere where id = dees;
  execute format(seen, eve) into n; perform pg_temp.is(n, 0, 'Comment after moving the rating');
  update public.ratings set album_id = album where id = dees;
  delete from public.ratings where id = dees;
  insert into public.ratings (id, album_id, user_id) values (dees, elsewhere, dee);
  execute format(seen, eve) into n; perform pg_temp.is(n, 0, 'Comment after deleting the rating and putting it back');
  perform pg_temp.act_as(fay);
  update public.ratings set album_id = elsewhere where id = fays;
  execute format(seen, eve) into n; perform pg_temp.is(n, 2, 'A third friend still reads them');
  perform pg_temp.act_as(dee);
  execute format(seen, eve) into n; perform pg_temp.is(n, 0, 'Comment after a third friend moved theirs');

  -- A new id, with the old one given to another rating.
  reset role;
  delete from private.rate_together_removed where viewer_id = dee and target_id = dees;
  update public.ratings set album_id = album where id = dees;
  perform pg_temp.act_as(dee);
  update public.ratings set id = gen_random_uuid() where id = dees;
  insert into public.ratings (id, album_id, user_id) values (dees, third, dee);
  execute format(seen, eve) into n; perform pg_temp.is(n, 0, 'Comment after changing the rating''s id');

  -- Dee added the album, so dee can delete it, and the rating with it.
  reset role;
  delete from private.rate_together_removed where viewer_id = dee and target_id = dees;
  delete from public.ratings where user_id = dee;
  insert into public.ratings (id, album_id, user_id) values (dees, album, dee);
  perform pg_temp.act_as(dee);
  delete from public.albums where id = album;
  insert into public.ratings (id, album_id, user_id) values (dees, third, dee);
  execute format(seen, eve) into n; perform pg_temp.is(n, 0, 'Comment after deleting the album');
  reset role;

  -- Deleting either account midway still works, with a rating on the album.
  foreach p in array array[dee, eve] loop
    album := pg_temp.album(fay, 2);
    insert into public.ratings (album_id, user_id) values (album, p), (album, fay);
    perform pg_temp.act_as(fay); elsewhere := public.invite_to_rate_together(album, p);
    perform pg_temp.act_as(p); perform public.accept_rate_together(elsewhere);
    reset role;
    delete from auth.users where id = p;
    if exists (select 1 from public.profiles where id = p) or exists (select 1 from private.rate_together_removed where p in (viewer_id, owner_id)) then
      raise exception 'Something outlived a deleted account';
    end if;
  end loop;
  perform pg_temp.is((select count(*)::int from public.ratings where user_id = fay), 3, 'The other person''s ratings');
end;
$$;

-- Leaving, too, says nothing about whether a Private friend had finished.
do $$
declare
  dee uuid := gen_random_uuid(); eve uuid := gen_random_uuid();
  finished uuid; unfinished uuid; p uuid; p2 uuid;
  shown constant text := 'select (to_jsonb(m) - ''id'' - ''album_id'' - ''changed_at'')::text from public.my_rate_together(%L) m';
  one text; two text; before text; after text;
begin
  perform pg_temp.friends(array[dee, eve]);
  finished := pg_temp.album(dee, 2); unfinished := pg_temp.album(dee, 2);
  perform pg_temp.act_as(dee);
  p := public.invite_to_rate_together(finished, eve); p2 := public.invite_to_rate_together(unfinished, eve);
  perform pg_temp.act_as(eve);
  perform public.accept_rate_together(p); perform public.accept_rate_together(p2);
  perform pg_temp.score_first(eve, finished, 2);
  reset role; update public.profiles set visibility = 'private' where id = eve;
  perform pg_temp.act_as(dee);
  -- Dee has finished both, so the first is revealed and the second still scoring.
  perform pg_temp.score_first(dee, finished, 2); perform pg_temp.score_first(dee, unfinished, 2);
  select to_jsonb(m)::text into before from public.my_rate_together(unfinished) m;
  perform public.leave_rate_together(p); perform public.leave_rate_together(p2);
  select to_jsonb(m)::text into after from public.my_rate_together(unfinished) m;
  perform pg_temp.is(after, before, 'Leaving a Private friend changed the row');
  execute format(shown, finished) into one; execute format(shown, unfinished) into two;
  perform pg_temp.is(one, two, 'Leaving shows whether a Private friend had finished');
  perform pg_temp.is(pg_temp.view(p2, 'status') || coalesce(pg_temp.view(p2, 'left_by'), '') || coalesce(pg_temp.view(p2, 'hidden'), ''), 'private', 'Left, with a Private friend');
  reset role; update public.profiles set visibility = 'friends' where id = eve;
  perform pg_temp.act_as(dee);
  perform pg_temp.is(pg_temp.view(p, 'status') || pg_temp.view(p2, 'status') || pg_temp.view(p2, 'left_by'), 'revealedleftme', 'No longer Private');
  reset role;
end;
$$;

-- Accepting again answers the same whether it's scoring, revealed or left, so it
-- never says whether a friend who is now Private had finished.
do $$
declare
  dee uuid := gen_random_uuid(); eve uuid := gen_random_uuid();
  pairings uuid[]; declined uuid; p uuid; album uuid; answer text; answers text[]; before text;
  stored constant text := 'select concat((select string_agg(r::text, '','' order by r.id) from private.rate_together r), (select string_agg(h::text, '','' order by h.pairing_id, h.viewer_id) from private.rate_together_hidden h))';
begin
  perform pg_temp.friends(array[dee, eve]);
  -- Dee invites eve to four albums: scoring, revealed, left and declined.
  for i in 1..4 loop
    album := pg_temp.album(dee, 1);
    perform pg_temp.act_as(dee); p := public.invite_to_rate_together(album, eve);
    perform pg_temp.act_as(eve);
    if i = 4 then
      perform public.decline_rate_together(p);
      declined := p;
    else
      perform public.accept_rate_together(p);
      pairings := pairings || p;
      if i = 2 then
        perform pg_temp.score_first(eve, album, 1);
        perform pg_temp.act_as(dee); perform pg_temp.score_first(dee, album, 1);
      elsif i = 3 then
        perform public.leave_rate_together(p);
      end if;
    end if;
    reset role;
  end loop;
  perform pg_temp.is((select string_agg(r.status::text, ' ' order by array_position(pairings, r.id)) from private.rate_together r where r.id = any(pairings)), 'scoring revealed left', 'The three pairings');
  update public.profiles set visibility = 'private' where id = dee;
  execute stored into before;

  foreach p in array pairings loop
    perform pg_temp.act_as(eve);
    begin
      perform public.accept_rate_together(p);
      answer := 'accepted';
    exception when others then answer := sqlstate || ' ' || sqlerrm;
    end;
    answers := answers || answer;
    perform pg_temp.is(public.decline_rate_together(p), false, 'Declining after accepting');
    perform pg_temp.act_as(dee);
    perform pg_temp.is(public.cancel_rate_together(p), false, 'Cancelling after it was accepted');
  end loop;
  perform pg_temp.is(answers, array['accepted', 'accepted', 'accepted'], 'Accepting again when scoring, revealed and left');
  perform pg_temp.act_as(eve);
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', declined), 'no_invite');
  reset role;
  execute stored into answer;
  perform pg_temp.is(answer, before, 'Answering again changed something');
end;
$$;

-- A waiting invite goes when both have finished.
do $$
declare
  dee uuid := gen_random_uuid(); eve uuid := gen_random_uuid();
  album uuid; p uuid; before text;
begin
  perform pg_temp.friends(array[dee, eve]);
  album := pg_temp.album(dee, 2);
  perform pg_temp.act_as(dee);
  p := public.invite_to_rate_together(album, eve);
  perform pg_temp.score_first(dee, album, 2);
  perform pg_temp.is(pg_temp.view(p, 'status'), 'pending', 'Invite with one finished');
  perform pg_temp.act_as(eve);
  perform pg_temp.score_first(eve, album, 1);
  perform pg_temp.is(pg_temp.view(p, 'status'), 'pending', 'Invite with one track to go');
  perform pg_temp.score_first(eve, album, 2);
  perform pg_temp.is(pg_temp.view(p, 'status'), null, 'Friend''s invite after both finished');
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'no_invite');
  perform pg_temp.act_as(dee);
  perform pg_temp.is(pg_temp.view(p, 'status'), null, 'Inviter''s invite after both finished');
  perform pg_temp.is(pg_temp.reads(eve, album), '2 1 0 0 0 0', 'Nothing hidden');
  perform pg_temp.refused(format('select public.invite_to_rate_together(%L, %L)', album, eve), 'both_finished');
  reset role;
  perform pg_temp.is((select count(*)::int from private.rate_together_log where inviter_id = dee), 1, 'It still counts towards the daily limit');

  -- Removing the last unscored track does the same.
  album := pg_temp.album(dee, 2);
  perform pg_temp.act_as(dee);
  p := public.invite_to_rate_together(album, eve);
  perform pg_temp.score_first(dee, album, 1);
  perform pg_temp.act_as(eve); perform pg_temp.score_first(eve, album, 1);
  perform pg_temp.is(pg_temp.view(p, 'status'), 'pending', 'Invite before the track goes');
  perform pg_temp.act_as(dee);
  delete from public.tracks where album_id = album and track_order = 2;
  perform pg_temp.is(pg_temp.view(p, 'status'), null, 'Invite after the track goes');

  -- Not while one is Private: the invite vanishing would say they had finished.
  reset role;
  album := pg_temp.album(dee, 1);
  perform pg_temp.act_as(dee);
  p := public.invite_to_rate_together(album, eve);
  reset role; update public.profiles set visibility = 'private' where id = eve;
  perform pg_temp.act_as(dee);
  perform pg_temp.score_first(dee, album, 1);
  select to_jsonb(m)::text into before from public.my_rate_together(album) m;
  perform pg_temp.act_as(eve); perform pg_temp.score_first(eve, album, 1);
  perform pg_temp.act_as(dee); perform pg_temp.score_first(dee, album, 1);
  perform pg_temp.is((select to_jsonb(m)::text from public.my_rate_together(album) m), before, 'The invite shows that a Private friend finished');
  -- Accepting still refuses, and the next save clears it away.
  reset role; update public.profiles set visibility = 'friends' where id = eve;
  perform pg_temp.act_as(eve);
  perform pg_temp.refused(format('select public.accept_rate_together(%L)', p), 'both_finished');
  perform pg_temp.score_first(eve, album, 1);
  perform pg_temp.is(pg_temp.view(p, 'status'), null, 'Invite once no longer Private');
  reset role;
end;
$$;
rollback;
