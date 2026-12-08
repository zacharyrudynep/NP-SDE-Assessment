-- rls_labels_activity.sql
-- Proves the labels, task_labels and task_activity tables from 0002 are isolated
-- per user, and that the activity history is written by the database only.
--
-- How to run: paste the whole file into the Supabase SQL editor and press Run.
-- One transaction: any failed check raises an error naming it and rolls everything
-- back. On success the last row reads "ALL LABEL/ACTIVITY RLS CHECKS PASSED" and the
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
  insert into public.labels (id, name, color) values ('aaaaaaaa-2222-4000-8000-00000000000a', 'Bug', 'ember');
  insert into public.task_labels (task_id, label_id) values ('aaaaaaaa-1111-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-00000000000a');

  select count(*) into n from public.task_activity where task_id = 'aaaaaaaa-1111-4000-8000-00000000000a';
  if n <> 2 then raise exception 'FAIL [A1] expected created + label_added activity, got % rows', n; end if;

  begin
    insert into public.labels (name) values ('bug'); -- same name, different case
    raise exception 'FAIL [A2] duplicate label name (case-insensitive) was allowed';
  exception when unique_violation then null;
  end;
end $$;

-- ---------------------------------------------------------------- user B ---
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-4000-8000-00000000000b","role":"authenticated"}', true);

do $$
declare n int;
begin
  insert into public.tasks (id, title) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'B task');
  insert into public.labels (id, name) values ('bbbbbbbb-2222-4000-8000-00000000000b', 'Bug'); -- same name is fine for another user
  insert into public.task_labels (task_id, label_id) values ('bbbbbbbb-1111-4000-8000-00000000000b', 'bbbbbbbb-2222-4000-8000-00000000000b');

  -- labels: read / update / delete / spoof
  select count(*) into n from public.labels;
  if n <> 1 then raise exception 'FAIL [B1] B should see only its own label, saw %', n; end if;
  update public.labels set name = 'hacked';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B2] unfiltered label update by B touched % rows', n; end if;
  delete from public.labels where id = 'aaaaaaaa-2222-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL [B3] B deleted A''s label'; end if;
  begin
    insert into public.labels (name, user_id) values ('planted', 'aaaaaaaa-0000-4000-8000-00000000000a');
    raise exception 'FAIL [B4] B created a label owned by A';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.labels set user_id = 'aaaaaaaa-0000-4000-8000-00000000000a';
    raise exception 'FAIL [B5] B handed its label to A';
  exception when insufficient_privilege then null;
  end;

  -- task_labels: cross-user links are impossible in every combination
  begin
    insert into public.task_labels (task_id, label_id)
    values ('bbbbbbbb-1111-4000-8000-00000000000b', 'aaaaaaaa-2222-4000-8000-00000000000a');
    raise exception 'FAIL [B6] B attached A''s label to its own task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.task_labels (task_id, label_id)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', 'bbbbbbbb-2222-4000-8000-00000000000b');
    raise exception 'FAIL [B7] B attached its label to A''s task';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.task_labels (task_id, label_id, user_id)
    values ('aaaaaaaa-1111-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-00000000000a');
    raise exception 'FAIL [B8] B created a link owned by A';
  exception when insufficient_privilege then null;
  end;
  select count(*) into n from public.task_labels;
  if n <> 1 then raise exception 'FAIL [B9] B should see only its own link, saw %', n; end if;

  -- task_activity: unreadable across users, and not writable by any client
  select count(*) into n from public.task_activity where task_id = 'aaaaaaaa-1111-4000-8000-00000000000a';
  if n <> 0 then raise exception 'FAIL [B10] B can read A''s activity'; end if;
  begin
    insert into public.task_activity (task_id, user_id, event)
    values ('bbbbbbbb-1111-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-00000000000b', 'created');
    raise exception 'FAIL [B11] a client inserted activity directly';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.task_activity;
    raise exception 'FAIL [B12] a client deleted activity';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.task_activity set event = 'created';
    raise exception 'FAIL [B13] a client edited activity';
  exception when insufficient_privilege then null;
  end;

  -- unfiltered link delete removes only B's own link
  delete from public.task_labels;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL [B14] unfiltered link delete by B removed % rows', n; end if;
end $$;

-- ------------------------------------------- user A: data intact, logging ---
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-4000-8000-00000000000a","role":"authenticated"}', true);

do $$
declare n int;
begin
  if (select name from public.labels where id = 'aaaaaaaa-2222-4000-8000-00000000000a') is distinct from 'Bug' then
    raise exception 'FAIL [A3] A''s label was changed or removed';
  end if;
  select count(*) into n from public.task_labels;
  if n <> 1 then raise exception 'FAIL [A4] A''s link was removed'; end if;

  update public.tasks set status = 'in_progress', position = 5 where id = 'aaaaaaaa-1111-4000-8000-00000000000a';
  update public.tasks set position = 6 where id = 'aaaaaaaa-1111-4000-8000-00000000000a'; -- reorder only: not logged
  select count(*) into n from public.task_activity where task_id = 'aaaaaaaa-1111-4000-8000-00000000000a';
  if n <> 3 then raise exception 'FAIL [A5] expected 3 activity rows after one status change, got %', n; end if;
  if not exists (select 1 from public.task_activity where event = 'status_changed' and from_value = 'todo' and to_value = 'in_progress') then
    raise exception 'FAIL [A6] status change was not logged correctly';
  end if;

  delete from public.task_labels;
  if not exists (select 1 from public.task_activity where event = 'label_removed' and to_value = 'Bug') then
    raise exception 'FAIL [A7] label removal was not logged';
  end if;

  -- deleting a label or a task cascades cleanly (no errors from the log triggers)
  insert into public.task_labels (task_id, label_id) values ('aaaaaaaa-1111-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-00000000000a');
  delete from public.labels where id = 'aaaaaaaa-2222-4000-8000-00000000000a';
  delete from public.tasks where id = 'aaaaaaaa-1111-4000-8000-00000000000a';
  select count(*) into n from public.task_activity;
  if n <> 0 then raise exception 'FAIL [A8] activity should be removed with its task, % rows left', n; end if;
end $$;

-- --------------------------------------------- signed-out (anon role) ------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

do $$
begin
  begin perform 1 from public.labels; raise exception 'FAIL [N1] anon can read labels';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.task_labels; raise exception 'FAIL [N2] anon can read task_labels';
  exception when insufficient_privilege then null; end;
  begin perform 1 from public.task_activity; raise exception 'FAIL [N3] anon can read activity';
  exception when insufficient_privilege then null; end;
end $$;

-- --------------------------------------------------------------- cleanup ---
reset role;
delete from auth.users where id in ('aaaaaaaa-0000-4000-8000-00000000000a', 'bbbbbbbb-0000-4000-8000-00000000000b');

select 'ALL LABEL/ACTIVITY RLS CHECKS PASSED' as result;

commit;
