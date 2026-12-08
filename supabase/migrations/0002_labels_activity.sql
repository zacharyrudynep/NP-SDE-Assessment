-- 0002_labels_activity.sql
-- Labels (with a task <-> label join table) and an automatic activity history.
-- Run once in the Supabase SQL editor after 0001_tasks.sql. Safe to re-run.
--
-- Ownership rules:
--   labels         owned directly: user_id = auth.uid()
--   task_labels    a row is yours only if BOTH the task and the label are yours,
--                  so nobody can attach their label to someone else's task (or vice versa)
--   task_activity  written only by database triggers (clients cannot insert, edit or
--                  delete history); readable only by the owner of the task

-- ---------------------------------------------------------------------------
-- labels
-- ---------------------------------------------------------------------------
create table if not exists public.labels (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  color      text not null default 'gold'
             check (color in ('gold', 'ember', 'rose', 'violet', 'sky', 'emerald', 'stone')),
  created_at timestamptz not null default now()
);

-- One label name per user, ignoring case.
create unique index if not exists labels_user_name_key on public.labels (user_id, lower(btrim(name)));

revoke all on public.labels from anon, public;
grant select, insert, update, delete on public.labels to authenticated;
alter table public.labels enable row level security;

drop policy if exists "labels_select_own" on public.labels;
create policy "labels_select_own" on public.labels
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "labels_insert_own" on public.labels;
create policy "labels_insert_own" on public.labels
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "labels_update_own" on public.labels;
create policy "labels_update_own" on public.labels
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "labels_delete_own" on public.labels;
create policy "labels_delete_own" on public.labels
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- task_labels (join table)
-- ---------------------------------------------------------------------------
create table if not exists public.task_labels (
  task_id    uuid not null references public.tasks (id) on delete cascade,
  label_id   uuid not null references public.labels (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, label_id)
);

create index if not exists task_labels_label_idx on public.task_labels (label_id);
create index if not exists task_labels_user_idx on public.task_labels (user_id);

revoke all on public.task_labels from anon, public;
grant select, insert, delete on public.task_labels to authenticated; -- no update: delete + insert instead
alter table public.task_labels enable row level security;

drop policy if exists "task_labels_select_own" on public.task_labels;
create policy "task_labels_select_own" on public.task_labels
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "task_labels_insert_own" on public.task_labels;
create policy "task_labels_insert_own" on public.task_labels
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid()))
    and exists (select 1 from public.labels l where l.id = label_id and l.user_id = (select auth.uid()))
  );

drop policy if exists "task_labels_delete_own" on public.task_labels;
create policy "task_labels_delete_own" on public.task_labels
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- task_activity (append-only history, written by triggers)
-- ---------------------------------------------------------------------------
create table if not exists public.task_activity (
  id         bigint generated always as identity primary key,
  task_id    uuid not null references public.tasks (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  event      text not null check (event in (
               'created', 'status_changed', 'priority_changed', 'title_changed',
               'due_changed', 'description_changed', 'label_added', 'label_removed')),
  from_value text,
  to_value   text,
  created_at timestamptz not null default now()
);

create index if not exists task_activity_task_idx on public.task_activity (task_id, created_at desc, id desc);

revoke all on public.task_activity from anon, public;
revoke insert, update, delete on public.task_activity from authenticated;
grant select on public.task_activity to authenticated;
alter table public.task_activity enable row level security;

drop policy if exists "task_activity_select_own" on public.task_activity;
create policy "task_activity_select_own" on public.task_activity
  for select to authenticated using ((select auth.uid()) = user_id);
-- No insert/update/delete policies: clients can't write history at all.

-- Trigger functions run as the table owner (security definer) so they can write the
-- log the client can't. They only ever copy values from a row the client was already
-- allowed to write, and record that row's own user_id.
create or replace function public.log_task_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.task_activity (task_id, user_id, event, to_value)
    values (new.id, new.user_id, 'created', new.status);
    return new;
  end if;

  if new.status is distinct from old.status then
    insert into public.task_activity (task_id, user_id, event, from_value, to_value)
    values (new.id, new.user_id, 'status_changed', old.status, new.status);
  end if;
  if new.priority is distinct from old.priority then
    insert into public.task_activity (task_id, user_id, event, from_value, to_value)
    values (new.id, new.user_id, 'priority_changed', old.priority, new.priority);
  end if;
  if new.title is distinct from old.title then
    insert into public.task_activity (task_id, user_id, event, from_value, to_value)
    values (new.id, new.user_id, 'title_changed', old.title, new.title);
  end if;
  if new.due_date is distinct from old.due_date then
    insert into public.task_activity (task_id, user_id, event, from_value, to_value)
    values (new.id, new.user_id, 'due_changed', old.due_date::text, new.due_date::text);
  end if;
  if new.description is distinct from old.description then
    insert into public.task_activity (task_id, user_id, event)
    values (new.id, new.user_id, 'description_changed');
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_log_activity on public.tasks;
create trigger tasks_log_activity
  after insert or update on public.tasks
  for each row execute function public.log_task_activity();

create or replace function public.log_task_label_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task_id  uuid := coalesce(new.task_id, old.task_id);
  v_label_id uuid := coalesce(new.label_id, old.label_id);
  v_user_id  uuid := coalesce(new.user_id, old.user_id);
  label_name text;
begin
  -- When a task or label is deleted, its task_labels rows cascade away; there is
  -- nothing (or no task) left to log against, so skip.
  if not exists (select 1 from public.tasks where id = v_task_id) then
    return null;
  end if;
  select name into label_name from public.labels where id = v_label_id;
  if label_name is null then
    return null;
  end if;
  insert into public.task_activity (task_id, user_id, event, to_value)
  values (v_task_id, v_user_id, case when tg_op = 'INSERT' then 'label_added' else 'label_removed' end, label_name);
  return null;
end;
$$;

drop trigger if exists task_labels_log_activity on public.task_labels;
create trigger task_labels_log_activity
  after insert or delete on public.task_labels
  for each row execute function public.log_task_label_activity();

-- The functions are trigger-only; nobody should call them directly.
revoke all on function public.log_task_activity() from public, anon, authenticated;
revoke all on function public.log_task_label_activity() from public, anon, authenticated;
