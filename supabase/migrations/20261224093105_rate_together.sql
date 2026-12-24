-- Rate Together: two friends score the same album, and neither can read the
-- other's opinions on it until both have scored every track. Additive only: no
-- existing row, policy or function is changed. Four private tables, extra
-- "hide" policies on scores, listens and comments, and triggers that notice when
-- somebody finishes.
--
-- The order matters if this stops halfway: hiding is in place before the
-- functions that let anyone start a pairing.

-- If something else is using these tables, give up instead of making the site wait.
set lock_timeout = '5s';

-- Pairings and invites. Nobody can read this table directly: my_rate_together()
-- returns only what each person may know.
create table if not exists private.rate_together (
  id          uuid primary key default gen_random_uuid(),
  inviter_id  uuid not null references public.profiles(id) on delete cascade,
  invitee_id  uuid not null references public.profiles(id) on delete cascade,
  album_id    uuid not null references public.albums(id) on delete cascade,
  -- A cancelled invite is deleted, and so is one still waiting when both have
  -- finished. Everything except "pending" is kept for good.
  status      text not null default 'pending' check (status in ('pending', 'declined', 'scoring', 'revealed', 'left')),
  created_at  timestamptz not null default clock_timestamp(),
  accepted_at timestamptz,
  -- When it was declined, revealed or left, and who caused it. Nobody if a
  -- friendship ended or a track was removed.
  ended_at    timestamptz,
  ended_by    uuid,
  -- When each person first finished.
  inviter_finished_at timestamptz,
  invitee_finished_at timestamptz,
  check (inviter_id <> invitee_id),
  unique (inviter_id, invitee_id, album_id)
);
-- One per two people and album, whoever asked. A declined invite doesn't stop
-- the other person from asking.
create unique index if not exists rate_together_pair_idx on private.rate_together
  (least(inviter_id, invitee_id), greatest(inviter_id, invitee_id), album_id) where status <> 'declined';
create index if not exists rate_together_invitee_idx on private.rate_together(invitee_id, album_id);
create index if not exists rate_together_album_idx on private.rate_together(album_id);

-- While a row is here, the viewer can't read the owner's opinions on the album.
-- It goes once the viewer has earned them, and never comes back.
create table if not exists private.rate_together_hidden (
  pairing_id uuid not null references private.rate_together(id) on delete cascade,
  viewer_id  uuid not null references public.profiles(id) on delete cascade,
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  album_id   uuid not null references public.albums(id) on delete cascade,
  primary key (pairing_id, viewer_id)
);
create index if not exists rate_together_hidden_viewer_idx on private.rate_together_hidden(viewer_id, album_id);
create index if not exists rate_together_hidden_owner_idx on private.rate_together_hidden(owner_id);
create index if not exists rate_together_hidden_album_idx on private.rate_together_hidden(album_id);

-- Comments outlive the track, album or rating they were on. This keeps hidden ones hidden.
create table if not exists private.rate_together_removed (
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  owner_id  uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null,
  primary key (viewer_id, owner_id, target_id)
);
create index if not exists rate_together_removed_owner_idx on private.rate_together_removed(owner_id);

-- For the daily limit. Kept apart, so a cancelled invite still counts.
create table if not exists private.rate_together_log (
  id         bigint generated always as identity primary key,
  inviter_id uuid not null references public.profiles(id) on delete cascade,
  sent_at    timestamptz not null default now()
);
create index if not exists rate_together_log_inviter_idx on private.rate_together_log(inviter_id, sent_at);

alter table private.rate_together enable row level security;
alter table private.rate_together_hidden enable row level security;
alter table private.rate_together_removed enable row level security;
alter table private.rate_together_log enable row level security;
revoke all on private.rate_together, private.rate_together_hidden, private.rate_together_removed, private.rate_together_log
  from public, anon, authenticated;

-- What the policies ask. Each takes no input, so Postgres runs it once per query
-- rather than once per row, and for most people it returns nothing. Signed-out
-- requests get everyone's list: signing out must not get round hiding when the
-- other person's profile is public. They live in "private", out of the API's reach.
create or replace function private.hidden_albums()
returns table (owner_id uuid, album_id uuid)
language sql stable security definer set search_path = '' rows 10
as $$
  select h.owner_id, h.album_id from private.rate_together_hidden h where h.viewer_id = (select auth.uid())
  union all
  select h.owner_id, h.album_id from private.rate_together_hidden h where (select auth.uid()) is null;
$$;

create or replace function private.hidden_tracks()
returns table (owner_id uuid, track_id uuid)
language sql stable security definer set search_path = '' rows 100
as $$
  select h.owner_id, t.id from private.hidden_albums() h join public.tracks t on t.album_id = h.album_id;
$$;

-- Where the other person's comments are hidden: on the album, its tracks, and
-- anyone's rating of it. Comments on their own rating go with the rating.
create or replace function private.hidden_comment_targets()
returns table (author_id uuid, target_id uuid)
language sql stable security definer set search_path = '' rows 100
as $$
  select h.owner_id, h.album_id from private.hidden_albums() h
  union all
  select h.owner_id, h.track_id from private.hidden_tracks() h
  union all
  select h.owner_id, r.id from private.hidden_albums() h join public.ratings r on r.album_id = h.album_id
  union all
  select g.owner_id, g.target_id from private.rate_together_removed g where g.viewer_id = (select auth.uid());
$$;

revoke all on function private.hidden_albums(), private.hidden_tracks(), private.hidden_comment_targets() from public;
grant execute on function private.hidden_albums(), private.hidden_tracks(), private.hidden_comment_targets() to anon, authenticated;

-- "Restrictive" policies can only take rows away from what the existing ones
-- allow. In one block, so running this again never leaves a gap.
do $$
begin
  drop policy if exists ratings_rate_together on public.ratings;
  create policy ratings_rate_together on public.ratings as restrictive for select to anon, authenticated
    using ((user_id, album_id) not in (select h.owner_id, h.album_id from private.hidden_albums() h));

  drop policy if exists track_ratings_rate_together on public.track_ratings;
  create policy track_ratings_rate_together on public.track_ratings as restrictive for select to anon, authenticated
    using ((user_id, track_id) not in (select h.owner_id, h.track_id from private.hidden_tracks() h));

  drop policy if exists listens_rate_together on public.listens;
  create policy listens_rate_together on public.listens as restrictive for select to anon, authenticated
    using ((user_id, album_id) not in (select h.owner_id, h.album_id from private.hidden_albums() h));

  drop policy if exists comments_rate_together on public.comments;
  create policy comments_rate_together on public.comments as restrictive for select to anon, authenticated
    using ((user_id, target_id) not in (select h.author_id, h.target_id from private.hidden_comment_targets() h));
end;
$$;

-- Whether this person has a score on every track the album has now. An album
-- without tracks is never finished.
create or replace function private.has_finished(person uuid, album uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.tracks t where t.album_id = album)
    and not exists (
      select 1 from public.tracks t
      where t.album_id = album
        and not exists (select 1 from public.track_ratings tr where tr.track_id = t.id and tr.user_id = person)
    );
$$;
revoke all on function private.has_finished(uuid, uuid) from public;

-- Brings one pairing up to date after something changed. It locks the pairing
-- first and only then looks at the scores, so of two people saving their last
-- score at once, the second to get the lock sees both. An invite still waiting
-- when both have finished could never be accepted, so it goes, as if cancelled.
create or replace function private.settle_rate_together(pairing uuid, actor uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  r private.rate_together;
  inviter_done boolean;
  invitee_done boolean;
begin
  select * into r from private.rate_together p where p.id = pairing for update;
  if not found or r.status not in ('pending', 'scoring', 'left') then
    return;
  end if;
  inviter_done := private.has_finished(r.inviter_id, r.album_id);
  invitee_done := private.has_finished(r.invitee_id, r.album_id);

  if r.status = 'pending' then
    -- It stays while either is Private: vanishing would say that they had finished.
    if inviter_done and invitee_done and not exists (
      select 1 from public.profiles p where p.id in (r.inviter_id, r.invitee_id) and p.visibility = 'private'
    ) then
      delete from private.rate_together p where p.id = r.id;
    end if;
  elsif r.status = 'left' then
    delete from private.rate_together_hidden h
      where h.pairing_id = r.id
        and ((h.viewer_id = r.inviter_id and inviter_done) or (h.viewer_id = r.invitee_id and invitee_done));
  elsif inviter_done and invitee_done then
    delete from private.rate_together_hidden h where h.pairing_id = r.id;
    update private.rate_together p set status = 'revealed', ended_at = clock_timestamp(), ended_by = actor where p.id = r.id;
  elsif (inviter_done and r.inviter_finished_at is null) or (invitee_done and r.invitee_finished_at is null) then
    update private.rate_together p set
      inviter_finished_at = case when inviter_done then coalesce(p.inviter_finished_at, clock_timestamp()) else p.inviter_finished_at end,
      invitee_finished_at = case when invitee_done then coalesce(p.invitee_finished_at, clock_timestamp()) else p.invitee_finished_at end
      where p.id = r.id;
  end if;
end;
$$;
revoke all on function private.settle_rate_together(uuid, uuid) from public;

-- A score was saved, from the site or the extension. Waiting invites are
-- included, so that a save and an acceptance at the same moment take turns.
create or replace function private.rate_together_after_score()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  pairing uuid;
begin
  for pairing in
    select p.id from private.rate_together p
      join public.tracks t on t.album_id = p.album_id
      where t.id = new.track_id
        and new.user_id in (p.inviter_id, p.invitee_id)
        and (p.status in ('pending', 'scoring')
          or exists (select 1 from private.rate_together_hidden h where h.pairing_id = p.id and h.viewer_id = new.user_id))
      order by p.id
  loop
    perform private.settle_rate_together(pairing, new.user_id);
  end loop;
  return null;
end;
$$;
revoke all on function private.rate_together_after_score() from public;
drop trigger if exists track_ratings_rate_together on public.track_ratings;
create trigger track_ratings_rate_together
  after insert or update on public.track_ratings
  for each row execute function private.rate_together_after_score();

-- Removing the last unscored track can finish an album too.
create or replace function private.rate_together_after_track_removed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  pairing uuid;
begin
  for pairing in
    select p.id from private.rate_together p
      where p.album_id = old.album_id
        and (p.status in ('pending', 'scoring') or exists (select 1 from private.rate_together_hidden h where h.pairing_id = p.id))
      order by p.id
  loop
    perform private.settle_rate_together(pairing, null);
  end loop;
  return null;
end;
$$;
revoke all on function private.rate_together_after_track_removed() from public;
drop trigger if exists tracks_rate_together_removed on public.tracks;
create trigger tracks_rate_together_removed
  after delete on public.tracks
  for each row execute function private.rate_together_after_track_removed();

-- Remember what is about to go, so comments left on it stay hidden.
create or replace function private.rate_together_before_removal()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'tracks' then
    insert into private.rate_together_removed (viewer_id, owner_id, target_id)
      select h.viewer_id, h.owner_id, old.id from private.rate_together_hidden h where h.album_id = old.album_id
      on conflict do nothing;
  else
    insert into private.rate_together_removed (viewer_id, owner_id, target_id)
      select h.viewer_id, h.owner_id, x.id
        from private.rate_together_hidden h
        cross join (
          select old.id
          union all select t.id from public.tracks t where t.album_id = old.id
          union all select a.id from public.ratings a where a.album_id = old.id
        ) x
        where h.album_id = old.id
      on conflict do nothing;
  end if;
  return old;
end;
$$;
revoke all on function private.rate_together_before_removal() from public;
drop trigger if exists tracks_rate_together_before_removal on public.tracks;
create trigger tracks_rate_together_before_removal
  before delete on public.tracks
  for each row execute function private.rate_together_before_removal();
drop trigger if exists albums_rate_together_before_removal on public.albums;
create trigger albums_rate_together_before_removal
  before delete on public.albums
  for each row execute function private.rate_together_before_removal();

-- The same for comments on a rating, which are found by the album it is on now.
-- Its owner may move it, delete it and put it back, or change its id. A deleted
-- account takes its ratings along, so only people who still exist are written.
create or replace function private.rate_together_rating_gone()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into private.rate_together_removed (viewer_id, owner_id, target_id)
    select h.viewer_id, h.owner_id, old.id
      from private.rate_together_hidden h
      join public.profiles v on v.id = h.viewer_id
      join public.profiles o on o.id = h.owner_id
      where h.album_id = old.album_id
    on conflict do nothing;
  return null;
end;
$$;
revoke all on function private.rate_together_rating_gone() from public;
drop trigger if exists ratings_rate_together_deleted on public.ratings;
create trigger ratings_rate_together_deleted
  after delete on public.ratings
  for each row execute function private.rate_together_rating_gone();
drop trigger if exists ratings_rate_together_moved on public.ratings;
create trigger ratings_rate_together_moved
  after update on public.ratings
  for each row when (old.album_id is distinct from new.album_id or old.id is distinct from new.id)
  execute function private.rate_together_rating_gone();

-- Hiding goes by album, so a track stays on the album it was added to. Nothing in
-- the app moves one. Refused whether or not anyone is paired, to give nothing away.
create or replace function private.keep_track_on_album()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  raise insufficient_privilege using message = 'A track cannot be moved to another album';
end;
$$;
revoke all on function private.keep_track_on_album() from public;
drop trigger if exists tracks_stay_on_album on public.tracks;
create trigger tracks_stay_on_album
  before update on public.tracks
  for each row when (old.album_id is distinct from new.album_id or old.id is distinct from new.id)
  execute function private.keep_track_on_album();

-- Ends an accepted pairing. Whoever has finished sees the other's scores now;
-- whoever hasn't sees them once they finish.
create or replace function private.end_rate_together(pairing uuid, actor uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Reveals it instead if both turn out to have finished.
  perform private.settle_rate_together(pairing, actor);
  update private.rate_together p set status = 'left', ended_at = clock_timestamp(), ended_by = actor
    where p.id = pairing and p.status = 'scoring';
  if found then
    perform private.settle_rate_together(pairing, actor);
  end if;
end;
$$;
revoke all on function private.end_rate_together(uuid, uuid) from public;

-- Unfriending cancels a waiting invite and counts as leaving.
create or replace function private.rate_together_after_unfriend()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  pairing uuid;
begin
  if public.are_friends(old.user_id, old.friend_id) then
    return null;
  end if;
  delete from private.rate_together p
    where p.status = 'pending'
      and least(p.inviter_id, p.invitee_id) = least(old.user_id, old.friend_id)
      and greatest(p.inviter_id, p.invitee_id) = greatest(old.user_id, old.friend_id);
  for pairing in
    select p.id from private.rate_together p
      where p.status = 'scoring'
        and least(p.inviter_id, p.invitee_id) = least(old.user_id, old.friend_id)
        and greatest(p.inviter_id, p.invitee_id) = greatest(old.user_id, old.friend_id)
      order by p.id
  loop
    perform private.end_rate_together(pairing, null);
  end loop;
  return null;
end;
$$;
revoke all on function private.rate_together_after_unfriend() from public;
drop trigger if exists friendships_rate_together on public.friendships;
create trigger friendships_rate_together
  after delete on public.friendships
  for each row when (old.status = 'accepted')
  execute function private.rate_together_after_unfriend();

reset lock_timeout;

-- The caller's pairings and invites, or only those on one album. The only way to
-- read a pairing. For people who aren't friends it returns nothing unless the
-- other profile is public, because then "hidden" still has to be explained.
create or replace function public.my_rate_together(target_album uuid default null)
returns table (
  id             uuid,
  album_id       uuid,
  album_title    text,
  album_artist   text,
  album_cover    text,
  other_id       uuid,
  other_name     text,
  other_avatar   text,
  is_friend      boolean,
  i_invited      boolean,
  -- "private" replaces the status of an accepted pairing, ended or not, while the
  -- other person is Private.
  status         text,
  -- "me", "them" or null, for a pairing that was left. Null while "private".
  left_by        text,
  other_private  boolean,
  -- Only while scoring.
  other_finished boolean,
  my_finished    boolean,
  -- Whether the other person's opinions are hidden from the caller right now.
  hidden         boolean,
  -- For an invite: whether either person has scored something already.
  already_scored boolean,
  -- When what the caller sees last changed, and when that was somebody else's doing.
  changed_at     timestamptz,
  news_at        timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select r.*, (select auth.uid()) as me, r.inviter_id = (select auth.uid()) as asked,
      case when r.inviter_id = (select auth.uid()) then r.invitee_id else r.inviter_id end as other
    from private.rate_together r
    where (r.inviter_id = (select auth.uid()) or r.invitee_id = (select auth.uid()))
      and (target_album is null or r.album_id = target_album)
      -- Only the inviter hears about a decline, and not once there is a newer invite.
      and (r.status <> 'declined' or (
        r.inviter_id = (select auth.uid())
        and not exists (
          select 1 from private.rate_together n
          where n.inviter_id = r.invitee_id and n.invitee_id = r.inviter_id and n.album_id = r.album_id and n.status <> 'declined'
        )
      ))
  ), seen as (
    select m.*, p.display_name, p.avatar_url, f.friends,
      p.visibility = 'private' as closed,
      -- However it ended, and also when the caller left: being told "left" or
      -- "revealed" would say whether the Private person had finished.
      p.visibility = 'private' and m.status in ('scoring', 'revealed', 'left') as masked,
      m.status = 'scoring' and private.has_finished(m.other, m.album_id) as other_done,
      private.has_finished(m.me, m.album_id) as my_done,
      case when m.asked then m.invitee_finished_at else m.inviter_finished_at end as other_done_at
    from mine m
    join public.profiles p on p.id = m.other
    cross join lateral (select public.are_friends(m.me, m.other) as friends) f
    where f.friends or p.visibility = 'public'
  )
  select s.id, s.album_id, a.title, a.artist, a.cover_image_url, s.other, s.display_name, s.avatar_url, s.friends, s.asked,
    case when s.masked then 'private' else s.status end,
    case when s.status = 'left' and not s.masked then case when s.ended_by = s.me then 'me' when s.ended_by = s.other then 'them' end end,
    s.closed,
    case when s.status = 'scoring' and not s.masked then s.other_done end,
    s.my_done,
    case when not s.masked then exists (select 1 from private.rate_together_hidden h where h.pairing_id = s.id and h.viewer_id = s.me) end,
    case when s.status = 'pending' and not s.closed then exists (
      select 1 from public.track_ratings tr join public.tracks t on t.id = tr.track_id
      where t.album_id = s.album_id and tr.user_id in (s.me, s.other)
    ) end,
    case
      when s.masked then s.accepted_at
      when s.status = 'pending' then s.created_at
      when s.status = 'scoring' then greatest(s.accepted_at, case when s.other_done then s.other_done_at end)
      else s.ended_at
    end,
    case
      when s.masked then null
      when s.status = 'pending' then case when not s.asked then s.created_at end
      when s.status = 'declined' then s.ended_at
      when s.status = 'scoring' then greatest(
        case when s.asked then s.accepted_at end,
        case when s.other_done and s.other_done_at > s.accepted_at then s.other_done_at end)
      when s.status = 'revealed' then case when s.ended_by is distinct from s.me then s.ended_at end
      when s.status = 'left' then case when s.ended_by = s.other then s.ended_at end
    end
  from seen s
  join public.albums a on a.id = s.album_id;
$$;
revoke all on function public.my_rate_together(uuid) from public, anon;
grant execute on function public.my_rate_together(uuid) to authenticated;

-- Invites one friend. The messages raised are codes for the app. Asking again
-- while an invite waits returns the same one.
create or replace function public.invite_to_rate_together(target_album uuid, friend uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  day_limit constant integer := 10;
  made uuid;
  r private.rate_together;
begin
  if me is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  if target_album is null or friend is null then
    raise exception 'bad_request';
  end if;

  -- One invite at a time per person, so two at once can't both fit under the limit.
  perform pg_advisory_xact_lock(hashtextextended('rate_together:' || me::text, 0));

  -- Hold the friendship until the invite is saved, then check it.
  perform 1 from public.friendships f
    where (f.user_id = me and f.friend_id = friend) or (f.friend_id = me and f.user_id = friend)
    order by f.id for share;
  if not public.are_friends(me, friend) then
    raise exception 'not_friends';
  end if;
  if exists (select 1 from public.profiles p where p.id = me and p.visibility = 'private') then
    raise exception 'you_are_private';
  end if;
  if exists (select 1 from public.profiles p where p.id = friend and p.visibility = 'private') then
    raise exception 'friend_is_private';
  end if;
  perform 1 from public.albums a where a.id = target_album for key share;
  if not found then
    raise exception 'no_album';
  end if;

  -- Before anything about scores: an existing pairing must not say who has finished.
  insert into private.rate_together (inviter_id, invitee_id, album_id)
    values (me, friend, target_album)
    on conflict do nothing
    returning rate_together.id into made;
  if made is null then
    select * into r from private.rate_together p
      where p.album_id = target_album
        and ((p.inviter_id = me and p.invitee_id = friend) or (p.inviter_id = friend and p.invitee_id = me and p.status <> 'declined'))
      -- A live one says more than an old decline.
      order by p.status = 'declined' limit 1;
    if r.status = 'pending' and r.inviter_id = me then
      return r.id;
    elsif r.status = 'pending' then
      raise exception 'they_invited_you';
    elsif r.status = 'declined' then
      raise exception 'declined';
    end if;
    raise exception 'already_paired';
  end if;

  -- Raising from here on also undoes the invite.
  if not exists (select 1 from public.tracks t where t.album_id = target_album) then
    raise exception 'no_tracks';
  end if;
  if private.has_finished(me, target_album) and private.has_finished(friend, target_album) then
    raise exception 'both_finished';
  end if;
  delete from private.rate_together_log l where l.inviter_id = me and l.sent_at <= now() - interval '24 hours';
  insert into private.rate_together_log (inviter_id) values (me);
  if (select count(*) from private.rate_together_log l where l.inviter_id = me) > day_limit then
    raise exception 'daily_limit';
  end if;
  return made;
end;
$$;

-- Accepts an invite sent to the caller. Hiding starts here, for both. Any other
-- id gets the same answer whether or not it exists.
create or replace function public.accept_rate_together(pairing uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  r private.rate_together;
  started timestamptz;
  inviter_done boolean;
  invitee_done boolean;
begin
  if me is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  select * into r from private.rate_together p where p.id = pairing and p.invitee_id = me;
  if not found then
    raise exception 'no_invite';
  end if;
  -- The friendship first and then the pairing, the order unfriending takes them in.
  perform 1 from public.friendships f
    where (f.user_id = me and f.friend_id = r.inviter_id) or (f.friend_id = me and f.user_id = r.inviter_id)
    order by f.id for share;
  select * into r from private.rate_together p where p.id = pairing and p.invitee_id = me for update;
  -- A second tap. The same answer once revealed or left, or it would say whether
  -- a friend who is now Private had finished.
  if found and r.accepted_at is not null then
    return;
  end if;
  if not found or r.status <> 'pending' or not public.are_friends(me, r.inviter_id) then
    raise exception 'no_invite';
  end if;
  if exists (select 1 from public.profiles p where p.id = me and p.visibility = 'private') then
    raise exception 'you_are_private';
  end if;
  if exists (select 1 from public.profiles p where p.id = r.inviter_id and p.visibility = 'private') then
    raise exception 'friend_is_private';
  end if;
  if not exists (select 1 from public.tracks t where t.album_id = r.album_id) then
    raise exception 'no_tracks';
  end if;
  inviter_done := private.has_finished(r.inviter_id, r.album_id);
  invitee_done := private.has_finished(me, r.album_id);
  if inviter_done and invitee_done then
    raise exception 'both_finished';
  end if;

  started := clock_timestamp();
  insert into private.rate_together_hidden (pairing_id, viewer_id, owner_id, album_id)
    values (r.id, r.inviter_id, me, r.album_id), (r.id, me, r.inviter_id, r.album_id);
  update private.rate_together p set status = 'scoring', accepted_at = started,
      inviter_finished_at = case when inviter_done then started end,
      invitee_finished_at = case when invitee_done then started end
    where p.id = r.id;
end;
$$;

-- Declines an invite sent to the caller. Says whether there was one waiting.
create or replace function public.decline_rate_together(pairing uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  update private.rate_together p set status = 'declined', ended_at = clock_timestamp(), ended_by = auth.uid()
    where p.id = pairing and p.invitee_id = auth.uid() and p.status = 'pending';
  return found;
end;
$$;

-- Takes back the caller's own waiting invite. Says whether there was one.
create or replace function public.cancel_rate_together(pairing uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  delete from private.rate_together p
    where p.id = pairing and p.inviter_id = auth.uid() and p.status = 'pending';
  return found;
end;
$$;

-- Leaves a pairing for good. Says nothing about whether there was one to leave,
-- because that would show whether someone who has gone Private has finished.
create or replace function public.leave_rate_together(pairing uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  if exists (select 1 from private.rate_together p where p.id = pairing and auth.uid() in (p.inviter_id, p.invitee_id)) then
    perform private.end_rate_together(pairing, auth.uid());
  end if;
end;
$$;

revoke all on function public.invite_to_rate_together(uuid, uuid), public.accept_rate_together(uuid),
  public.decline_rate_together(uuid), public.cancel_rate_together(uuid), public.leave_rate_together(uuid) from public, anon;
grant execute on function public.invite_to_rate_together(uuid, uuid), public.accept_rate_together(uuid),
  public.decline_rate_together(uuid), public.cancel_rate_together(uuid), public.leave_rate_together(uuid) to authenticated;
