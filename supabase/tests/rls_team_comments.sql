-- rls_team_comments.sql
-- Proves the team_members, task_assignees and task_comments tables from 0003 are
-- isolated per user, and that assignments are logged by the database.
--
-- How to run: paste the whole file into the Supabase SQL editor and press Run.
-- One transaction: any failed check raises an error naming it and rolls everything
-- back. On success the last row reads "ALL TEAM/COMMENT RLS CHECKS PASSED" and the
-- temporary users (and all their data, via cascades) are removed again.

begin;

insert into auth.users (id, aud, role, is_anonymous, created_at, updated_at)
values
  ('aaaaaaaa-0000-4000-8000-00000000000a', 'authenticated', 'authenticated', true, now(), now()),
  ('bbbbbbbb-0000-4000-8000-00000000000b', 'authenticated', 'authenticated', true, now(), now());

set local role authenticated;

-- ---------------------------------------------------------------- user A ---
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  insert into public.tasks (id, title) values ('aaaaaaaa-1111-4000-8000-00000000000a', 'A task');
  insert into public.team_members (id, name, color) values ('aaaaaaaa-3333-4000-8000-00000000000a', 'Maya', 'sky');
  insert into public.task_assignees (task_id, member_id) values ('aaaaaaaa-1111-4000-8000-00000000000a', 'aaaaaaaa-3333-4000-8000-00000000000a');
  insert into public.task_comments (id, task_id, body) values ('aaaaaaaa-4444-4000-8000-00000000000a', 'aaaaaaaa-1111-4000-8000-00000000000a', 'A comment');

  select count(*) into n from public.task_activity
  where task_id = 'aaaaaaaa-1111-4000-8000-00000000000a' and event = 'assignee_added' and to_value = 'Maya';
  if n <> 1 then raise exception 'FAIL [A1] expected one assignee_added activity row, got %', n; end if;

  begin
    insert into public.team_members (name) values ('  maya '); -- same name, different case and spacing
    raise exception 'FAIL [A2] duplicate member name was allowed';
  exception when unique_violation then null;
  end;
  begin
    insert into public.task_comments (task_id, body) values ('aaaaaaaa-1111-4000-8000-00000000000a', '   ');
    raise exception 'FAIL [A3] blank comment was allowed';
  exception when check_violation then null;
  end;
end $$;

-- ---------------------------------------------------------------- user B ---
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare n int;
begin
  insert into public.tasks (id, title) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'B task');
  insert into public.team_members (id, name) values ('bbbbbbbb-3333-4000-8000-00000000000b', 'Maya'); -- same name is fine for another user
  insert into public.task_assignees (task_id, member_id) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'bbbbbbbb-3333-4000-8000-00000000000b');
  insert into public.task_comments (task_id, body) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'B comment');

  -- team_members: read / update / delete / spoof
  select count(*) into n from public.team_members;
  if n <> 1 then raise exception 'FAIL [B1] B should see only its own member, saw %', n; end if;
  update public.team_members set name = 'hacked';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B2] unfiltered member update by B touched % rows', n; end if;
  delete from public.team_members where id = 'aaaaaaaa-3333-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL [B3] B deleted A''s member'; end if;
  begin
    insert into public.team_members (name, user_id) values ('planted', 'aaaaaaaa-0000-4000-8000-00000000000a');
    raise exception 'FAIL [B4] B created a member owned by A';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.team_members set user_id = 'aaaaaaaa-0000-4000-8000-00000000000a';
    raise exception 'FAIL [B5] B handed its member to A';
  exception when insufficient_privilege then null;
  end;

  -- task_assignees: cross-user links are impossible in every combination
  begin
    insert into public.task_assignees (task_id, member_id)
    values ('bbbbbbbb-1111-4000-8000-00000000000b', 'aaaaaaaa-3333-4000-8000-00000000000a');
    raise exception 'FAIL [B6] B assigned A''s member to its own task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.task_assignees (task_id, member_id)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', 'bbbbbbbb-3333-4000-8000-00000000000b');
    raise exception 'FAIL [B7] B assigned its member to A''s task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.task_assignees (task_id, member_id, user_id)
    values ('bbbbbbbb-1111-4000-8000-00000000000b', 'bbbbbbbb-3333-4000-8000-00000000000b', 'aaaaaaaa-0000-4000-8000-00000000000a');
    raise exception 'FAIL [B8] B created an assignment owned by A';
  exception when insufficient_privilege or unique_violation then null;
  end;
  select count(*) into n from public.task_assignees;
  if n <> 1 then raise exception 'FAIL [B9] B should see only its own assignment, saw %', n; end if;
  delete from public.task_assignees;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B10] unfiltered assignee delete by B touched % rows', n; end if;
  begin
    update public.task_assignees set member_id = member_id;
    raise exception 'FAIL [B11] task_assignees should not be updatable';
  exception when insufficient_privilege then null;
  end;

  -- task_comments
  select count(*) into n from public.task_comments;
  if n <> 1 then raise exception 'FAIL [B12] B should see only its own comment, saw %', n; end if;
  begin
    insert into public.task_comments (task_id, body) values ('aaaaaaaa-1111-4000-8000-00000000000a', 'sneaky');
    raise exception 'FAIL [B13] B commented on A''s task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.task_comments (task_id, body, user_id) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'spoof', 'aaaaaaaa-0000-4000-8000-00000000000a');
    raise exception 'FAIL [B14] B created a comment owned by A';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.task_comments set body = 'edited';
    raise exception 'FAIL [B15] comments should not be editable';
  exception when insufficient_privilege then null;
  end;
  delete from public.task_comments;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B16] unfiltered comment delete by B touched % rows', n; end if;

  -- TRUNCATE ignores RLS, so nobody but the owner may run it
  begin
    truncate public.tasks cascade;
    raise exception 'FAIL [B20] authenticated users can truncate tasks';
  exception when insufficient_privilege then null;
  end;

  -- activity: B sees its own assignment history only, and can't write it
  select count(*) into n from public.task_activity where event in ('assignee_added', 'assignee_removed');
  if n <> 2 then raise exception 'FAIL [B17] B should see its own added + removed rows only, saw %', n; end if;
  begin
    insert into public.task_activity (task_id, user_id, event) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-00000000000b', 'assignee_added');
    raise exception 'FAIL [B18] B wrote activity directly';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.log_task_assignee_activity();
    raise exception 'FAIL [B19] B could call the trigger function';
  exception when insufficient_privilege or feature_not_supported then null;
  end;
end $$;

-- ------------------------------------------------- back to A: unchanged ---
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare n int; nm text;
begin
  select name into nm from public.team_members where id = 'aaaaaaaa-3333-4000-8000-00000000000a';
  if nm is distinct from 'Maya' then raise exception 'FAIL [A4] A''s member was changed or removed (%)', nm; end if;
  select count(*) into n from public.task_assignees;
  if n <> 1 then raise exception 'FAIL [A5] A''s assignment was changed (% rows)', n; end if;
  select count(*) into n from public.task_comments;
  if n <> 1 then raise exception 'FAIL [A6] A''s comment was changed (% rows)', n; end if;

  -- deleting a member or a task cascades cleanly (no errors from the log trigger)
  delete from public.team_members where id = 'aaaaaaaa-3333-4000-8000-00000000000a';
  select count(*) into n from public.task_assignees;
  if n <> 0 then raise exception 'FAIL [A7] assignment should be removed with its member'; end if;
  delete from public.tasks where id = 'aaaaaaaa-1111-4000-8000-00000000000a';
  select count(*) into n from public.task_comments;
  if n <> 0 then raise exception 'FAIL [A8] comments should be removed with their task, % left', n; end if;
end $$;

-- --------------------------------------------- signed-out (anon role) ------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin perform 1 from public.team_members; raise exception 'FAIL [N1] anon can read team_members';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.task_assignees; raise exception 'FAIL [N2] anon can read task_assignees';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.task_comments; raise exception 'FAIL [N3] anon can read task_comments';
  exception when insufficient_privilege then null; end;
end $$;

-- --------------------------------------------------------------- cleanup ---
reset role;
delete from auth.users where id in ('aaaaaaaa-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-00000000000b');

select 'ALL TEAM/COMMENT RLS CHECKS PASSED' as result;

commit;
