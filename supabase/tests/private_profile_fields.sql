-- Who can read which profile details. Changes nothing: everything is rolled back.
-- Emails and last visits stay private; search matches a full email but never shows it.
begin;
do $$
declare
  ann uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); cat uuid := gen_random_uuid();
  col text; who text; n int; seen timestamptz;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (ann, ann || '@Example.test', '{"display_name":"Ann 100% Qzx"}'), (bob, bob || '@example.test', '{"display_name":"Bob Qzx"}'),
    (cat, cat || '@example.test', '{"display_name":"Cat Qzx"}');
  update public.profiles set visibility = 'public', last_seen_notifications = '2026-01-02' where id = ann;
  insert into public.friendships (user_id, friend_id) values (ann, bob);

  foreach who in array array['authenticated', 'anon'] loop
    perform set_config('request.jwt.claims', case when who = 'anon' then '{"role":"anon"}' else json_build_object('sub', bob, 'role', who)::text end, true);
    execute format('set local role %I', who);
    foreach col in array array['email', 'last_seen_notifications', '*'] loop
      begin
        execute format('select count(*) from (select %s from public.profiles where id = %L) x', col, ann) into n;
        raise exception '% can read profiles.%', who, col;
      exception when insufficient_privilege then null; end;
    end loop;
    begin
      perform 1 from public.profiles where email ilike '%example%';
      raise exception '% can filter by email', who;
    exception when insufficient_privilege then null; end;
    select count(*) into n from (select id, display_name, avatar_url, visibility, created_at, favorite_track_id, hide_activity, share_listening from public.profiles where id = ann) x;
    if n <> 1 then raise exception '% lost the public details', who; end if;
    if who = 'anon' then
      begin perform public.search_profiles('Ann'); raise exception 'anon can search'; exception when insufficient_privilege then null; end;
      begin perform public.my_last_seen_notifications(); raise exception 'anon can read a last visit'; exception when insufficient_privilege then null; end;
    end if;
    reset role;
  end loop;

  -- Search, as Bob.
  perform set_config('request.jwt.claims', json_build_object('sub', bob, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.search_profiles(' ' || upper(ann || '@example.test') || ' ') s where s.id = ann;
  if n <> 1 then raise exception 'full email not found'; end if;
  if exists (select 1 from public.search_profiles(ann || '@example')) or exists (select 1 from public.search_profiles('@example.test')) then raise exception 'part of an email matched'; end if;
  select count(*) into n from public.search_profiles('qzx');
  if n <> 2 then raise exception 'name search found %, expected the 2 others', n; end if;
  select count(*) into n from public.search_profiles('0% q');
  if n <> 1 then raise exception 'a percent sign is not plain text'; end if;
  if exists (select 1 from public.search_profiles('%%')) then raise exception 'wildcards list people'; end if;
  if (select to_jsonb(s) ? 'email' from public.search_profiles('Ann 100') s) then raise exception 'search returns an email'; end if;

  -- Your own last visit: read and saved by you, and by nobody else.
  update public.profiles set last_seen_notifications = '2026-03-04' where id = bob;
  update public.profiles set last_seen_notifications = '2026-03-04' where id = ann;
  select public.my_last_seen_notifications() into seen;
  if seen is distinct from '2026-03-04'::timestamptz then raise exception 'own last visit not saved or read'; end if;
  reset role;
  if (select last_seen_notifications from public.profiles where id = ann) <> '2026-01-02'::timestamptz then raise exception 'changed someone else''s last visit'; end if;
end $$;
rollback;
