-- Let an account be deleted when the person has scored something, without
-- taking anybody else's scores with it. Both parts are needed, and part 1 comes
-- first: part 2 alone would let the delete go through and remove every album
-- that person added, with everyone's scores on it.

-- Changing the link locks albums and profiles for a moment. If something else is
-- using them, give up and change nothing instead of making the site wait.
set lock_timeout = '5s';

-- 1. Albums are shared: created_by is who added it, not an owner. Keep the album
--    when that person's account goes. No adder means nobody can edit or delete it
--    from the site, because null never equals a user's id in the policies.
--    The app names this constraint in its queries, so the name must not change.
alter table public.albums
  alter column created_by drop not null,
  drop constraint if exists albums_created_by_fkey,
  add constraint albums_created_by_fkey
    foreign key (created_by) references public.profiles(id) on delete set null;

reset lock_timeout;

-- 2. Deleting an account cascades to its scores. By then the profile is gone, so
--    writing an overall rating for it broke the whole delete. The only change to
--    this function is the profile check.
create or replace function public.recalc_overall_rating()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_track_id uuid;
  v_user_id  uuid;
  v_album_id uuid;
  v_avg      numeric(5,2);
begin
  if (tg_op = 'DELETE') then
    v_track_id := old.track_id;
    v_user_id  := old.user_id;
    if not exists (select 1 from public.profiles where id = v_user_id) then
      return null;
    end if;
  else
    v_track_id := new.track_id;
    v_user_id  := new.user_id;
  end if;

  select album_id into v_album_id from public.tracks where id = v_track_id;
  if v_album_id is null then
    return null;
  end if;

  select round(avg(tr.rating), 2) into v_avg
  from public.track_ratings tr
  join public.tracks t on t.id = tr.track_id
  where t.album_id = v_album_id and tr.user_id = v_user_id;

  insert into public.ratings (album_id, user_id, overall_rating)
  values (v_album_id, v_user_id, v_avg)
  on conflict (album_id, user_id)
  do update set overall_rating = excluded.overall_rating, updated_at = now();

  return null;
end;
$$;
