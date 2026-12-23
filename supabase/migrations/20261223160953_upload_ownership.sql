-- Uploads (covers and avatars) belong to the person who made them. Files live in
-- a folder named after their owner's id: people add files to their own folder,
-- and replace or remove only their own files. Everyone can still see them.
--
-- Only the rules change; no file or file record is touched. One block, so either
-- every rule changes or none does. If something else is using the table, give up
-- and change nothing instead of making uploads wait.
set lock_timeout = '5s';

do $$
begin
drop policy if exists media_auth_insert on storage.objects;
create policy media_auth_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('covers', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- "using" is the file as it is now, "with check" is the file afterwards, so a
-- file can't be moved to another folder or bucket, or given to someone else.
drop policy if exists media_auth_update on storage.objects;
create policy media_auth_update on storage.objects for update to authenticated
  using (
    bucket_id in ('covers', 'avatars')
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id in ('covers', 'avatars')
    and owner_id = (select auth.uid())::text
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- owner_id replaces the older owner column, which Supabase has deprecated.
drop policy if exists media_owner_delete on storage.objects;
create policy media_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id in ('covers', 'avatars')
    and owner_id = (select auth.uid())::text
  );
end;
$$;

reset lock_timeout;
