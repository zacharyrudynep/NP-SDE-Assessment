-- rls_isolation.sql
-- Proves that two guest users cannot read, change or delete each other's tasks.
--
-- How to run: paste the whole file into the Supabase SQL editor and press Run.
-- It runs as one transaction (begin ... commit). If any check fails it raises an error naming the
-- check, and everything is rolled back. On success the final result row says
-- "ALL RLS CHECKS PASSED" and the two temporary test users (and their tasks,
-- via on delete cascade) are removed again.
--
-- Each user is simulated exactly as PostgREST does it: switch to the
-- `authenticated` role and set request.jwt.claims, which auth.uid() reads.

begin;

-- Two throwaway anonymous users.
insert into auth.users (id, aud, role, is_anonymous, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'authenticated', 'authenticated', true, now(), now()),
  ('bbbbbbbb-0000-4000-8000-000000000002', 'authenticated', 'authenticated', true, now(), now());

-- ---------------------------------------------------------------- user A ---
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);

do $$
declare n int;
begin
  -- user_id is filled in from auth.uid() by default.
  insert into public.tasks (id, title) values ('aaaaaaaa-1111-4000-8000-000000000001', 'A private task');
  select count(*) into n from public.tasks;
  if n <> 1 then raise exception 'FAIL [A1] A should see exactly its own 1 task, saw %', n; end if;
  if (select user_id from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001')
     <> 'aaaaaaaa-0000-4000-8000-000000000001' then
    raise exception 'FAIL [A2] user_id default did not use auth.uid()';
  end if;
end $$;

-- ---------------------------------------------------------------- user B ---
select set_config('request.jwt.claims',
  '{"sub":"bbbbbbbb-0000-4000-8000-000000000002","role":"authenticated","is_anonymous":true}', true);

do $$
declare n int;
begin
  insert into public.tasks (id, title) values ('bbbbbbbb-1111-4000-8000-000000000002', 'B private task');

  -- READ: B sees only its own task.
  select count(*) into n from public.tasks;
  if n <> 1 then raise exception 'FAIL [B1] B should see only its own 1 task, saw %', n; end if;
  select count(*) into n from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001';
  if n <> 0 then raise exception 'FAIL [B2] B can read A''s task'; end if;

  -- UPDATE hand-off: B cannot give its own task to A. No WHERE clause, so only
  -- the UPDATE policy's WITH CHECK is in play (not the SELECT policy).
  begin
    update public.tasks set user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
    raise exception 'FAIL [B3] B reassigned its task to A';
  exception when insufficient_privilege then null; -- 42501: rejected by RLS
  end;

  -- UPDATE: B cannot change A's task, whether targeted by id or not.
  update public.tasks set title = 'hacked by B', status = 'done'
   where id = 'aaaaaaaa-1111-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL [B4] B updated % of A''s rows by id', n; end if;
  update public.tasks set title = 'hacked by B', status = 'done'; -- every row B can reach
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B5] unfiltered update by B touched % rows, expected only its own 1', n; end if;

  -- DELETE: same two forms.
  delete from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL [B6] B deleted % of A''s rows by id', n; end if;
  delete from public.tasks; -- every row B can reach
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B7] unfiltered delete by B removed % rows, expected only its own 1', n; end if;

  -- INSERT spoofing: B cannot create a task owned by A.
  begin
    insert into public.tasks (title, user_id)
    values ('planted by B', 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FAIL [B8] B inserted a task owned by A';
  exception when insufficient_privilege then null;
  end;
end $$;

-- ------------------------------------------------- user A checks its data ---
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-0000-4000-8000-000000000001","role":"authenticated","is_anonymous":true}', true);

do $$
declare t public.tasks;
begin
  select * into t from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001';
  if not found then raise exception 'FAIL [A3] A''s task disappeared'; end if;
  if t.title <> 'A private task' or t.status <> 'todo' then
    raise exception 'FAIL [A4] A''s task was modified: % / %', t.title, t.status;
  end if;
  if (select count(*) from public.tasks) <> 1 then
    raise exception 'FAIL [A5] A should still see exactly its own 1 task';
  end if;
  -- A can still edit and delete its own task (policies are not simply "deny all").
  update public.tasks set status = 'done' where id = t.id;
  if not found then raise exception 'FAIL [A6] A could not update its own task'; end if;
end $$;

-- --------------------------------------------- signed-out (anon role) ------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  perform 1 from public.tasks;
  raise exception 'FAIL [N1] signed-out requests can read tasks';
exception when insufficient_privilege then null;
end $$;

-- --------------------------------------------------------------- cleanup ---
reset role;
delete from auth.users where id in (
  'aaaaaaaa-0000-4000-8000-000000000001',
  'bbbbbbbb-0000-4000-8000-000000000002'
);

select 'ALL RLS CHECKS PASSED' as result;

commit;
