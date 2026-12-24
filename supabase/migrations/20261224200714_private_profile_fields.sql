-- Keep email addresses, and when someone last opened their updates, to
-- themselves. Row rules decide whose profile you can read; the column grants
-- here decide which details. A new column on profiles can't be read through the
-- API until it is added to this list.
--
-- Nothing stored changes. If something else is using the table, give up instead
-- of making it wait.
set lock_timeout = '5s';

revoke select on public.profiles from anon, authenticated;
grant select (id, display_name, avatar_url, visibility, created_at, favorite_track_id, hide_activity, share_listening)
  on public.profiles to anon, authenticated;

-- Your own last visit to your updates, for the badge on Activity.
create or replace function public.my_last_seen_notifications()
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select p.last_seen_notifications from public.profiles p where p.id = auth.uid();
$$;
revoke execute on function public.my_last_seen_notifications() from public, anon;
grant execute on function public.my_last_seen_notifications() to authenticated;

-- Find people by part of their name, or by their full email. The email is
-- matched against the one they sign in with, and never returned.
drop function if exists public.search_profiles(text);
create function public.search_profiles(q text)
returns table (id uuid, display_name text, avatar_url text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.display_name, p.avatar_url
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.id <> auth.uid()
    and length(trim(q)) >= 2
    and (lower(u.email) = lower(trim(q)) or strpos(lower(p.display_name), lower(trim(q))) > 0)
  order by p.display_name
  limit 20;
$$;
revoke execute on function public.search_profiles(text) from public, anon;
grant execute on function public.search_profiles(text) to authenticated;
