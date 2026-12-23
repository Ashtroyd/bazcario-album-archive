-- Rollback-only checks with invented people and files; every change is undone.
-- Runs every case, then fails with a list of the ones that went wrong.
begin;
do $$
declare
  me    text := gen_random_uuid()::text;
  other text := gen_random_uuid()::text;
  b text; mine text; theirs text; elsewhere text;
  put text; upsert text;
  cases jsonb; c jsonb; got int; bad text[] := '{}';
begin
  if not (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass) then
    raise exception 'Row level security is off for uploads';
  end if;
  -- Supabase blocks deleting file records by hand unless this is set, as its Storage API does.
  perform set_config('storage.allow_delete_query', 'true', true);

  -- %1 bucket, %2 path, %3 the uploader: the Storage API records whoever is signed in.
  put := 'insert into storage.objects (bucket_id, name, owner, owner_id) values (%1$L, %2$L, %3$L, %3$L)';
  upsert := put || ' on conflict (bucket_id, name) do update set owner = excluded.owner, owner_id = excluded.owner_id';

  foreach b in array array['covers', 'avatars'] loop
    mine := me || '/a.png'; theirs := other || '/a.png';
    elsewhere := case b when 'covers' then 'avatars' else 'covers' end;
    -- who: signed-in person, or null for signed out. rows: how many should change; 0 also accepts a refusal.
    -- Cases that should change something are kept for the next ones; the rest are undone.
    cases := jsonb_build_array(
      -- Allowed.
      jsonb_build_object('who', me, 'rows', 1, 'what', 'add my file', 'sql', format(put, b, mine, me)),
      jsonb_build_object('who', other, 'rows', 1, 'what', 'add their own file', 'sql', format(put, b, theirs, other)),
      jsonb_build_object('who', me, 'rows', 1, 'what', 'upload over my file', 'sql', format(upsert, b, mine, me)),
      jsonb_build_object('who', me, 'rows', 1, 'what', 'upsert a new file', 'sql', format(upsert, b, me || '/b.png', me)),
      jsonb_build_object('who', me, 'rows', 1, 'what', 'replace my file', 'sql',
        format('update storage.objects set owner_id = %L where bucket_id = %L and name = %L', me, b, mine)),
      jsonb_build_object('who', me, 'rows', 1, 'what', 'rename my file in my folder', 'sql',
        format('update storage.objects set name = %L where bucket_id = %L and name = %L', me || '/c.png', b, me || '/b.png')),
      jsonb_build_object('who', me, 'rows', 1, 'what', 'delete my file', 'sql',
        format('delete from storage.objects where bucket_id = %L and name = %L', b, me || '/c.png')),
      -- Refused: someone else's folder and files.
      jsonb_build_object('who', other, 'rows', 0, 'what', 'add to my folder', 'sql', format(put, b, me || '/x.png', other)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'add to my folder in my name', 'sql', format(put, b, me || '/x.png', me)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'upload over my file', 'sql', format(upsert, b, mine, other)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'upload over my file in my name', 'sql', format(upsert, b, mine, me)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'update my file', 'sql',
        format('update storage.objects set name = name where bucket_id = %L and name = %L', b, mine)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'claim my file', 'sql',
        format('update storage.objects set owner = %L, owner_id = %1$L where bucket_id = %L and name = %L', other, b, mine)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'move my file to their folder', 'sql',
        format('update storage.objects set name = %L, owner = %L, owner_id = %2$L where bucket_id = %L and name = %L', other || '/x.png', other, b, mine)),
      jsonb_build_object('who', other, 'rows', 0, 'what', 'delete my file', 'sql',
        format('delete from storage.objects where bucket_id = %L and name = %L', b, mine)),
      -- Refused: my own file, sent somewhere it doesn't belong.
      jsonb_build_object('who', me, 'rows', 0, 'what', 'move my file to another folder', 'sql',
        format('update storage.objects set name = %L where bucket_id = %L and name = %L', other || '/x.png', b, mine)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'move my file to another folder in the other bucket', 'sql',
        format('update storage.objects set bucket_id = %L, name = %L where bucket_id = %L and name = %L', elsewhere, other || '/x.png', b, mine)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'move my file to an unknown bucket', 'sql',
        format('update storage.objects set bucket_id = %L where bucket_id = %L and name = %L', 'elsewhere', b, mine)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'give my file away', 'sql',
        format('update storage.objects set owner = %L, owner_id = %1$L where bucket_id = %L and name = %L', other, b, mine)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'add outside any folder', 'sql', format(put, b, 'x.png', me)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'add a file named like my folder', 'sql', format(put, b, me, me)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'add with my folder further down', 'sql', format(put, b, other || '/' || mine, me)),
      jsonb_build_object('who', me, 'rows', 0, 'what', 'add to an unknown bucket', 'sql', format(put, 'elsewhere', mine, me)),
      -- Refused: signed out.
      jsonb_build_object('who', null, 'rows', 0, 'what', 'add to my folder', 'sql', format(put, b, me || '/x.png', null)),
      jsonb_build_object('who', null, 'rows', 0, 'what', 'upload over my file', 'sql', format(upsert, b, mine, null)),
      jsonb_build_object('who', null, 'rows', 0, 'what', 'update my file', 'sql',
        format('update storage.objects set name = name where bucket_id = %L and name = %L', b, mine)),
      jsonb_build_object('who', null, 'rows', 0, 'what', 'delete my file', 'sql',
        format('delete from storage.objects where bucket_id = %L and name = %L', b, mine)),
      -- Everyone can still see files.
      jsonb_build_object('who', other, 'rows', 1, 'what', 'see my file', 'sql',
        format('select 1 from storage.objects where bucket_id = %L and name = %L', b, mine)),
      jsonb_build_object('who', null, 'rows', 1, 'what', 'see my file', 'sql',
        format('select 1 from storage.objects where bucket_id = %L and name = %L', b, mine))
    );

    for c in select * from jsonb_array_elements(cases) loop
      begin
        perform set_config('request.jwt.claim.sub', coalesce(c->>'who', ''), true);
        perform set_config('request.jwt.claims', case when c->>'who' is null then '{"role":"anon"}'
          else json_build_object('sub', c->>'who', 'role', 'authenticated')::text end, true);
        perform set_config('role', case when c->>'who' is null then 'anon' else 'authenticated' end, true);
        execute c->>'sql';
        get diagnostics got = row_count;
        perform set_config('role', 'none', true);
        if (c->>'rows')::int = 0 then raise exception using errcode = 'UNDO1'; end if;
      exception
        when sqlstate 'UNDO1' then null;       -- Undoes the attempt; "got" is kept.
        when insufficient_privilege then got := 0;
      end;
      if got <> (c->>'rows')::int then
        bad := bad || format('%s, %s: %s (%s rows, expected %s)', b,
          case c->>'who' when me then 'me' when other then 'someone else' else 'signed out' end, c->>'what', got, c->>'rows');
      end if;
    end loop;
  end loop;

  if cardinality(bad) > 0 then
    raise exception E'% upload rule(s) broken:\n%', cardinality(bad), array_to_string(bad, E'\n');
  end if;
  raise notice 'All % upload checks passed', jsonb_array_length(cases) * 2;
end;
$$;
rollback;
