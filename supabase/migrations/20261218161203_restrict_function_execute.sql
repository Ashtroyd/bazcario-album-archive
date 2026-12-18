-- Stop signed-out visitors (anon) calling SECURITY DEFINER functions over the
-- REST API. Postgres grants EXECUTE to PUBLIC by default, so revoke that too.
--
-- Trigger functions: nobody calls these directly; triggers still fire.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.recalc_overall_rating() from public, anon, authenticated;
-- Signed-in users only (friend search, friendship check).
revoke execute on function public.search_profiles(text) from public, anon;
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
grant execute on function public.search_profiles(text) to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
-- can_view_user and has_friend_link stay callable by anon: RLS policies that
-- apply to every role use them, and revoking would turn signed-out reads into
-- permission errors instead of empty results.
