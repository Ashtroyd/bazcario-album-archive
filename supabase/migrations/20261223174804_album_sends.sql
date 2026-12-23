-- Send an album to a friend, with an optional note. Additive only: three new
-- tables and five functions; nothing that exists is changed.

-- New links to profiles and albums lock those tables for a moment. If something
-- else is using them, give up and change nothing instead of making the site wait.
set lock_timeout = '5s';

create table if not exists public.album_sends (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  album_id     uuid not null references public.albums(id) on delete cascade,
  note         text check (char_length(note) between 1 and 200),
  created_at   timestamptz not null default now(),
  check (sender_id <> recipient_id),
  -- One live send per sender, friend and album. Also serves lookups by sender.
  unique (sender_id, recipient_id, album_id)
);
create index if not exists album_sends_recipient_idx on public.album_sends(recipient_id, created_at desc);
create index if not exists album_sends_album_idx on public.album_sends(album_id);

-- Dismissing is private to the recipient, so it has its own table: nothing the
-- sender can read about a send changes when it is dismissed.
create table if not exists public.album_send_dismissals (
  send_id      uuid primary key references public.album_sends(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade
);
create index if not exists album_send_dismissals_recipient_idx on public.album_send_dismissals(recipient_id);

-- When each person sent something in the last day, for the limit. Kept apart from
-- the sends, so taking one back removes it completely but still counts.
create table if not exists private.album_send_log (
  id        bigint generated always as identity primary key,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  sent_at   timestamptz not null default now()
);
create index if not exists album_send_log_sender_idx on private.album_send_log(sender_id, sent_at);

reset lock_timeout;

alter table public.album_sends enable row level security;
alter table public.album_send_dismissals enable row level security;
alter table private.album_send_log enable row level security;
revoke all on public.album_sends, public.album_send_dismissals from anon, authenticated;
revoke all on private.album_send_log from public, anon, authenticated;
-- Named columns, not the whole table: Postgres's hidden xmax column changes when
-- a send is dismissed, and a grant on the whole table would show it to the sender.
grant select (id, sender_id, recipient_id, album_id, note, created_at) on public.album_sends to authenticated;
grant all on public.album_sends, public.album_send_dismissals to service_role;

-- Whether the caller dismissed this send. Nobody reads the dismissals table
-- directly, not even their own rows; this answers only for the person asking.
create or replace function public.dismissed_by_me(send uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.album_send_dismissals d
    where d.send_id = send and d.recipient_id = (select auth.uid())
  );
$$;
revoke all on function public.dismissed_by_me(uuid) from public, anon;
grant execute on function public.dismissed_by_me(uuid) to authenticated;

-- Both people see a send only while they are friends; the recipient only until
-- they dismiss it. There are no write policies: the functions below do all writing.
drop policy if exists album_sends_select on public.album_sends;
create policy album_sends_select on public.album_sends for select to authenticated
  using (
    (
      sender_id = (select auth.uid())
      or (
        recipient_id = (select auth.uid())
        and not public.dismissed_by_me(id)
      )
    )
    and public.are_friends(sender_id, recipient_id)
  );

-- Sends an album to every friend given, or to nobody. Friends who already have
-- it from the caller are skipped, dismissed or not, so the answer gives nothing
-- away. Returns how many were sent. The messages raised are codes for the app.
create or replace function public.send_album(target_album uuid, friend_ids uuid[], send_note text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  day_limit constant integer := 20;
  recipients uuid[];
  clean_note text := nullif(regexp_replace(send_note, '^\s+|\s+$', '', 'g'), '');
  sent integer;
begin
  if me is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  select array_agg(distinct f) into recipients from unnest(friend_ids) f;
  if target_album is null or recipients is null or array_position(recipients, null) is not null then
    raise exception 'bad_request';
  end if;
  if char_length(clean_note) > 200 then
    raise exception 'note_too_long';
  end if;
  if cardinality(recipients) > day_limit then
    raise exception 'daily_limit';
  end if;

  -- One send at a time per person, so two at once can't both fit under the limit.
  perform pg_advisory_xact_lock(hashtextextended('album_sends:' || me::text, 0));

  perform 1 from public.albums a where a.id = target_album for key share;
  if not found then
    raise exception 'no_album';
  end if;

  -- Hold the friendships until the send is saved, then check them.
  perform 1 from public.friendships f
    where (f.user_id = me and f.friend_id = any(recipients))
       or (f.friend_id = me and f.user_id = any(recipients))
    order by f.id
    for share;
  if exists (select 1 from unnest(recipients) r where not public.are_friends(me, r)) then
    raise exception 'not_friends';
  end if;

  insert into public.album_sends (sender_id, recipient_id, album_id, note)
    select me, r, target_album, clean_note from unnest(recipients) r
    on conflict (sender_id, recipient_id, album_id) do nothing;
  get diagnostics sent = row_count;

  delete from private.album_send_log l where l.sender_id = me and l.sent_at <= now() - interval '24 hours';
  insert into private.album_send_log (sender_id) select me from generate_series(1, sent);
  -- Raising here undoes everything above.
  if sent > 0 and (select count(*) from private.album_send_log l where l.sender_id = me) > day_limit then
    raise exception 'daily_limit';
  end if;
  return sent;
end;
$$;
revoke all on function public.send_album(uuid, uuid[], text) from public, anon;
grant execute on function public.send_album(uuid, uuid[], text) to authenticated;

-- Takes back the caller's own send. Says nothing about whether there was one.
create or replace function public.take_back_album(target_album uuid, friend uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  delete from public.album_sends s
    where s.sender_id = auth.uid() and s.recipient_id = friend and s.album_id = target_album;
end;
$$;
revoke all on function public.take_back_album(uuid, uuid) from public, anon;
grant execute on function public.take_back_album(uuid, uuid) to authenticated;

-- Removes a send from the caller's own list. Anyone else's id does nothing.
create or replace function public.dismiss_album_send(send uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  insert into public.album_send_dismissals (send_id, recipient_id)
    select s.id, s.recipient_id from public.album_sends s
    where s.id = send and s.recipient_id = auth.uid()
      and public.are_friends(s.sender_id, s.recipient_id)
    on conflict (send_id) do nothing;
end;
$$;
revoke all on function public.dismiss_album_send(uuid) from public, anon;
grant execute on function public.dismiss_album_send(uuid) to authenticated;

-- Undoes a dismissal of the caller's own. Anyone else's id does nothing.
create or replace function public.restore_album_send(send uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise insufficient_privilege using message = 'signed_out';
  end if;
  delete from public.album_send_dismissals d
    where d.send_id = send and d.recipient_id = auth.uid();
end;
$$;
revoke all on function public.restore_album_send(uuid) from public, anon;
grant execute on function public.restore_album_send(uuid) to authenticated;
