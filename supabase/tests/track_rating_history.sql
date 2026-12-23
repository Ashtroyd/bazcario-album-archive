-- Rollback-only checks: existing rows are fixtures; every change is undone.
begin;
do $$
declare
  owner_id uuid;
  other_id uuid;
  track uuid;
  album uuid;
  before_overall numeric;
  kept int;
begin
  -- Someone's score on an album another person can also see.
  select tr.user_id, tr.track_id, t.album_id into owner_id, track, album
    from public.track_ratings tr join public.tracks t on t.id = tr.track_id
    join public.friendships f on f.status = 'accepted' and tr.user_id in (f.user_id, f.friend_id)
    limit 1;
  select case when f.user_id = owner_id then f.friend_id else f.user_id end into other_id
    from public.friendships f where f.status = 'accepted' and owner_id in (f.user_id, f.friend_id) limit 1;
  if owner_id is null or other_id is null then
    raise exception 'Requires a score by someone with an accepted friend';
  end if;
  if has_table_privilege('anon', 'public.track_rating_history', 'select')
     or has_table_privilege('authenticated', 'public.track_rating_history', 'insert')
     or has_table_privilege('authenticated', 'public.track_rating_history', 'update')
     or has_table_privilege('authenticated', 'public.track_rating_history', 'delete') then
    raise exception 'Unexpected track_rating_history privileges';
  end if;

  delete from public.track_rating_history where user_id = owner_id and track_id = track;
  update public.track_ratings set updated_at = now() - interval '30 days', rating = 5
    where user_id = owner_id and track_id = track;
  delete from public.track_rating_history where user_id = owner_id and track_id = track;

  -- As the person scoring: 5 for a month, then 8, then 8.4 straight after.
  perform set_config('request.jwt.claims', json_build_object('sub', owner_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', owner_id::text, true);
  set local role authenticated;
  update public.track_ratings set rating = 8 where user_id = owner_id and track_id = track;
  update public.track_ratings set rating = 8.4 where user_id = owner_id and track_id = track;
  update public.track_ratings set notes = 'History test' where user_id = owner_id and track_id = track;
  select count(*) into kept from public.track_rating_history where user_id = owner_id and track_id = track;
  if kept <> 1 then raise exception 'Expected one old score, found %', kept; end if;
  if not exists (select 1 from public.track_rating_history
                 where user_id = owner_id and track_id = track and rating = 5
                   and scored_at = now() - interval '30 days') then
    raise exception 'The old score or its date is wrong';
  end if;
  reset role;

  -- A friend sees the score but not its history.
  perform set_config('request.jwt.claims', json_build_object('sub', other_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', other_id::text, true);
  set local role authenticated;
  if exists (select 1 from public.track_rating_history where user_id = owner_id) then
    raise exception 'A friend could read score history';
  end if;
  reset role;

  -- A later change dates from the last one, and clearing keeps the score too.
  update public.track_rating_history set replaced_at = now() - interval '2 days'
    where user_id = owner_id and track_id = track;
  delete from public.track_ratings where user_id = owner_id and track_id = track;
  if not exists (select 1 from public.track_rating_history
                 where user_id = owner_id and track_id = track and rating = 8.4
                   and scored_at = now() - interval '2 days') then
    raise exception 'A cleared score was not kept';
  end if;

  -- Deleting the album still works and leaves no history behind.
  delete from public.albums where id = album;
  if exists (select 1 from public.track_rating_history h
             left join public.tracks t on t.id = h.track_id where t.id is null)
     or exists (select 1 from public.track_rating_history where track_id = track) then
    raise exception 'History outlived its album';
  end if;
end $$;
rollback;
