-- Rollback-only checks with invented people and albums; every change is undone.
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

do $$
declare
  sender uuid := gen_random_uuid(); friend uuid := gen_random_uuid(); second uuid := gen_random_uuid();
  pending uuid := gen_random_uuid(); stranger uuid := gen_random_uuid();
  crowd uuid[] := array(select gen_random_uuid() from generate_series(1, 21));
  a1 uuid; a2 uuid; a3 uuid; send uuid; other_send uuid; again uuid;
  before_view text; after_view text; n int; col text; fn text;
  sender_view constant text := 'select string_agg(s::text, E''\n'') from (select id, sender_id, recipient_id, album_id, note, created_at from public.album_sends) s';
begin
  -- Nobody can write directly, and signed-out visitors can do nothing.
  foreach fn in array array['public.send_album(uuid,uuid[],text)', 'public.take_back_album(uuid,uuid)', 'public.dismiss_album_send(uuid)', 'public.restore_album_send(uuid)', 'public.dismissed_by_me(uuid)'] loop
    if has_function_privilege('anon', fn, 'execute') then raise exception 'Signed-out visitors can call %', fn; end if;
  end loop;
  foreach col in array array['public.album_sends', 'public.album_send_dismissals', 'private.album_send_log'] loop
    if has_any_column_privilege('anon', col, 'select, insert, update') or has_any_column_privilege('authenticated', col, 'insert, update')
       or has_table_privilege('authenticated', col, 'delete, truncate') or has_table_privilege('anon', col, 'delete, truncate') then
      raise exception 'Unexpected privileges on %', col;
    end if;
    if not (select relrowsecurity from pg_class where oid = col::regclass) then raise exception 'No row level security on %', col; end if;
  end loop;
  foreach col in array array['public.album_send_dismissals', 'private.album_send_log'] loop
    if has_any_column_privilege('authenticated', col, 'select') then raise exception '% is readable', col; end if;
  end loop;

  insert into auth.users (id, email) select p, p || '@example.test' from unnest(array[sender, friend, second, pending, stranger] || crowd) p;
  insert into public.friendships (user_id, friend_id, status) values
    (sender, friend, 'accepted'), (second, sender, 'accepted'), (friend, second, 'accepted'), (sender, pending, 'pending');
  insert into public.friendships (user_id, friend_id, status) select sender, p, 'accepted' from unnest(crowd) p;
  -- Neither privacy setting affects sending or receiving.
  update public.profiles set visibility = 'private', hide_activity = true where id in (sender, friend);
  insert into public.albums (title, artist, created_by) values ('One', 'Nobody', stranger) returning id into a1;
  insert into public.albums (title, artist, created_by) values ('Two', 'Nobody', stranger) returning id into a2;
  insert into public.albums (title, artist, created_by) values ('Three', 'Nobody', stranger) returning id into a3;

  -- Refused, whole: a stranger or a waiting request anywhere in the list, and bad input.
  perform pg_temp.act_as(sender);
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, array[friend, stranger]), 'not_friends');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, array[friend, pending]), 'not_friends');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, array[friend, sender]), 'not_friends');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, array[friend, null]), 'bad_request');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, '{}'::uuid[]), 'bad_request');
  perform pg_temp.refused(format('select public.send_album(%L, null)', a1), 'bad_request');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', gen_random_uuid(), array[friend]), 'no_album');
  perform pg_temp.refused(format('select public.send_album(%L, %L, %L)', a1, array[friend], repeat('x', 201)), 'note_too_long');
  if exists (select 1 from public.album_sends) then raise exception 'A refused send left something behind'; end if;
  perform pg_temp.refused(format('insert into public.album_sends (sender_id, recipient_id, album_id) values (%L, %L, %L)', sender, friend, a1), '42501');

  -- Two friends, one of them named twice; the note is trimmed.
  if public.send_album(a1, array[friend, second, friend], E' \n' || repeat('x', 200) || '  ') <> 2 then raise exception 'Expected two sends'; end if;
  if public.send_album(a2, array[friend], E' \t\n ') <> 1 then raise exception 'Blank note refused'; end if;
  if (select count(*) from public.album_sends where note = repeat('x', 200)) <> 2
     or not exists (select 1 from public.album_sends where album_id = a2 and note is null) then raise exception 'Notes saved wrongly'; end if;
  select id into other_send from public.album_sends where recipient_id = second;

  -- Each friend sees only their own; everyone else sees nothing.
  perform pg_temp.act_as(friend);
  if (select count(*) from public.album_sends) <> 2 or exists (select 1 from public.album_sends where recipient_id <> friend) then
    raise exception 'A recipient should see exactly their own sends';
  end if;
  select id into send from public.album_sends where album_id = a1;
  perform public.dismiss_album_send(other_send); -- somebody else's: does nothing
  perform public.take_back_album(a1, second);    -- not theirs to take back
  perform pg_temp.refused(format('update public.album_sends set note = %L where id = %L', 'x', send), '42501');
  perform pg_temp.refused(format('delete from public.album_sends where id = %L', send), '42501');
  perform pg_temp.refused(format('insert into public.album_send_dismissals values (%L, %L)', send, friend), '42501');
  perform pg_temp.act_as(second);
  if (select count(*) from public.album_sends) <> 1 then raise exception 'Somebody else dismissed or took back a send'; end if;
  foreach again in array array[pending, stranger] loop
    perform pg_temp.act_as(again);
    if exists (select 1 from public.album_sends) then raise exception 'An outsider can read sends'; end if;
  end loop;
  perform pg_temp.act_as(null);
  perform pg_temp.refused('select id from public.album_sends', '42501');
  perform pg_temp.refused('select send_id from public.album_send_dismissals', '42501');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, array[friend]), '42501');
  perform pg_temp.refused(format('select public.dismiss_album_send(%L)', send), '42501');
  perform pg_temp.refused(format('select public.restore_album_send(%L)', send), '42501');
  perform pg_temp.refused(format('select public.dismissed_by_me(%L)', send), '42501');

  -- Dismissing: gone for the friend, and nothing at all changes for the sender.
  perform pg_temp.act_as(sender);
  perform public.dismiss_album_send(send); -- the sender can't dismiss it
  execute sender_view into before_view;
  perform pg_temp.act_as(friend);
  if (select count(*) from public.album_sends) <> 2 then raise exception 'The sender dismissed it'; end if;
  perform public.dismiss_album_send(send);
  perform public.dismiss_album_send(send);
  if exists (select 1 from public.album_sends where id = send) then raise exception 'Dismissed send still shows'; end if;
  if (select count(*) from public.album_sends) <> 1 then raise exception 'Dismissing one hid another'; end if;
  if public.dismissed_by_me(send) is not true then raise exception 'The recipient is not told they dismissed it'; end if;
  perform pg_temp.refused('select send_id from public.album_send_dismissals', '42501');
  perform pg_temp.act_as(sender);
  execute sender_view into after_view;
  if after_view is distinct from before_view then raise exception 'The sender can tell it was dismissed'; end if;
  if public.dismissed_by_me(send) is not false then raise exception 'The sender is told it was dismissed'; end if;
  perform pg_temp.refused('select send_id from public.album_send_dismissals', '42501');
  foreach col in array array['xmin', 'xmax', 'cmin', 'cmax', 'ctid'] loop
    perform pg_temp.refused(format('select %I from public.album_sends', col), '42501');
  end loop;
  -- Sending again gives the same answer whether it was dismissed (a1) or not (a2).
  if public.send_album(a1, array[friend]) <> 0 or public.send_album(a2, array[friend]) <> 0 then
    raise exception 'Sending again differs or makes a second send';
  end if;
  perform pg_temp.act_as(friend);
  if exists (select 1 from public.album_sends where album_id = a1) then raise exception 'Sending again undid a dismissal'; end if;

  -- Undo: only the friend who dismissed it can bring it back, and the sender can't tell.
  foreach again in array array[sender, second, stranger] loop
    perform pg_temp.act_as(again);
    perform public.restore_album_send(send);
  end loop;
  perform pg_temp.act_as(friend);
  if exists (select 1 from public.album_sends where id = send) then raise exception 'Somebody else restored a dismissed send'; end if;
  perform pg_temp.refused(format('delete from public.album_send_dismissals where send_id = %L', send), '42501');
  perform public.restore_album_send(gen_random_uuid());
  perform public.restore_album_send(send);
  perform public.restore_album_send(send);
  if (select count(*) from public.album_sends) <> 2 or not exists (select 1 from public.album_sends where id = send) then
    raise exception 'Restoring did not bring the send back';
  end if;
  perform pg_temp.act_as(sender);
  execute sender_view into after_view;
  if after_view is distinct from before_view then raise exception 'The sender can tell it was restored'; end if;
  if public.send_album(a1, array[friend]) <> 0 then raise exception 'Sending again differs after a restore'; end if;
  perform pg_temp.act_as(friend);
  perform public.dismiss_album_send(send);
  if exists (select 1 from public.album_sends where id = send) then raise exception 'A restored send could not be dismissed again'; end if;

  -- Unfriending hides both directions at once; friends again brings back only the undismissed.
  if public.send_album(a3, array[sender]) <> 1 then raise exception 'Friend could not send back'; end if;
  reset role;
  delete from public.friendships where user_id = sender and friend_id = friend;
  foreach again in array array[sender, friend] loop
    perform pg_temp.act_as(again);
    if exists (select 1 from public.album_sends where sender in (sender_id, recipient_id) and friend in (sender_id, recipient_id)) then
      raise exception 'Sends still show after unfriending';
    end if;
  end loop;
  perform pg_temp.act_as(sender);
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a3, array[second, friend]), 'not_friends');
  if exists (select 1 from public.album_sends where album_id = a3) then raise exception 'Part of a refused send went out'; end if;
  reset role;
  insert into public.friendships (user_id, friend_id, status) values (friend, sender, 'accepted');
  perform pg_temp.act_as(friend);
  if (select count(*) from public.album_sends where recipient_id = friend) <> 1 then raise exception 'Expected only the undismissed send back'; end if;

  -- Taking back removes it, and sending again after that is new, even if it had been dismissed.
  perform pg_temp.act_as(sender);
  perform public.take_back_album(a1, friend);
  if exists (select 1 from public.album_sends where id = send) then raise exception 'Not taken back'; end if;
  perform public.send_album(a1, array[friend]);
  perform pg_temp.act_as(friend);
  if not exists (select 1 from public.album_sends where album_id = a1 and id <> send) then raise exception 'New send does not show'; end if;

  -- The daily limit: 4 used so far, counting the one taken back. 16 more fit, 17 don't.
  perform pg_temp.act_as(sender);
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, crowd), 'daily_limit');
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, crowd[1:17]), 'daily_limit');
  select count(*) into n from public.album_sends where sender_id = sender;
  if n <> 3 then raise exception 'A send over the limit left something behind'; end if;
  if public.send_album(a1, crowd[1:16]) <> 16 then raise exception 'Sends within the limit refused'; end if;
  perform public.take_back_album(a1, crowd[1]);
  perform pg_temp.refused(format('select public.send_album(%L, %L)', a1, crowd[1:1]), 'daily_limit');
  if public.send_album(a1, array[friend]) <> 0 then raise exception 'Sending again counted towards the limit'; end if;
  reset role;
  update private.album_send_log set sent_at = now() - interval '24 hours' where sender_id = sender;
  perform pg_temp.act_as(sender);
  if public.send_album(a1, crowd[1:1]) <> 1 then raise exception 'The limit did not lift after 24 hours'; end if;

  -- Deleting the album, then either person, takes the sends with it.
  perform pg_temp.act_as(friend);
  perform public.dismiss_album_send(id) from public.album_sends where album_id = a1 and recipient_id = friend;
  reset role;
  delete from public.albums where id = a1;
  if exists (select 1 from public.album_sends where album_id = a1) or exists (select 1 from public.album_send_dismissals where recipient_id = friend) then
    raise exception 'Sends outlived their album';
  end if;
  insert into public.album_sends (sender_id, recipient_id, album_id) values (second, sender, a2), (second, friend, a2);
  insert into public.album_send_dismissals select s.id, s.recipient_id from public.album_sends s where s.recipient_id = friend;
  delete from auth.users where id = friend;
  if exists (select 1 from public.album_sends where friend in (sender_id, recipient_id)) or exists (select 1 from public.album_send_dismissals where recipient_id = friend) then
    raise exception 'Sends outlived the recipient';
  end if;
  if (select count(*) from public.album_sends where sender_id = second) <> 1 then raise exception 'Another person''s send was lost'; end if;
  delete from auth.users where id = sender;
  if exists (select 1 from public.album_sends where sender in (sender_id, recipient_id)) or exists (select 1 from private.album_send_log where sender_id = sender) then
    raise exception 'Sends outlived the sender';
  end if;
end;
$$;
rollback;
