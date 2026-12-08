-- 0003_team_comments.sql
-- Team members, task assignees and task comments.
-- Run once in the Supabase SQL editor after 0002_labels_activity.sql. Safe to re-run.
--
-- Ownership rules (same pattern as labels):
--   team_members    owned directly: user_id = auth.uid()
--   task_assignees  a row is yours only if BOTH the task and the member are yours
--   task_comments   yours, and only on your own tasks
-- Assignments are recorded in task_activity by a trigger, like label changes.

-- ---------------------------------------------------------------------------
-- team_members
-- ---------------------------------------------------------------------------
create table if not exists public.team_members (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  color      text not null default 'gold'
             check (color in ('gold', 'ember', 'rose', 'violet', 'sky', 'emerald', 'stone')),
  created_at timestamptz not null default now()
);

-- One member name per user, ignoring case.
create unique index if not exists team_members_user_name_key on public.team_members (user_id, lower(btrim(name)));

revoke all on public.team_members from anon, authenticated, public;
grant select, insert, update, delete on public.team_members to authenticated;
alter table public.team_members enable row level security;

drop policy if exists "team_members_select_own" on public.team_members;
create policy "team_members_select_own" on public.team_members
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "team_members_insert_own" on public.team_members;
create policy "team_members_insert_own" on public.team_members
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "team_members_update_own" on public.team_members;
create policy "team_members_update_own" on public.team_members
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "team_members_delete_own" on public.team_members;
create policy "team_members_delete_own" on public.team_members
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- task_assignees (join table: a task can have several members)
-- ---------------------------------------------------------------------------
create table if not exists public.task_assignees (
  task_id    uuid not null references public.tasks (id) on delete cascade,
  member_id  uuid not null references public.team_members (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (task_id, member_id)
);

create index if not exists task_assignees_member_idx on public.task_assignees (member_id);
create index if not exists task_assignees_user_idx on public.task_assignees (user_id);

revoke all on public.task_assignees from anon, authenticated, public;
grant select, insert, delete on public.task_assignees to authenticated; -- no update: delete + insert instead
alter table public.task_assignees enable row level security;

drop policy if exists "task_assignees_select_own" on public.task_assignees;
create policy "task_assignees_select_own" on public.task_assignees
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "task_assignees_insert_own" on public.task_assignees;
create policy "task_assignees_insert_own" on public.task_assignees
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid()))
    and exists (select 1 from public.team_members m where m.id = member_id and m.user_id = (select auth.uid()))
  );

drop policy if exists "task_assignees_delete_own" on public.task_assignees;
create policy "task_assignees_delete_own" on public.task_assignees
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- task_comments
-- ---------------------------------------------------------------------------
create table if not exists public.task_comments (
  id         uuid primary key default gen_random_uuid(),
  task_id    uuid not null references public.tasks (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists task_comments_task_idx on public.task_comments (task_id, created_at);
create index if not exists task_comments_user_idx on public.task_comments (user_id);

revoke all on public.task_comments from anon, authenticated, public;
grant select, insert, delete on public.task_comments to authenticated; -- comments are not edited
alter table public.task_comments enable row level security;

drop policy if exists "task_comments_select_own" on public.task_comments;
create policy "task_comments_select_own" on public.task_comments
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "task_comments_insert_own" on public.task_comments;
create policy "task_comments_insert_own" on public.task_comments
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.tasks t where t.id = task_id and t.user_id = (select auth.uid()))
  );

drop policy if exists "task_comments_delete_own" on public.task_comments;
create policy "task_comments_delete_own" on public.task_comments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Supabase's default privileges grant ALL on new tables to authenticated, so a
-- plain grant would leave UPDATE in place (RLS would still block it, as there is
-- no update policy). Join tables are never updated: remove the privilege outright,
-- including on task_labels from 0002.
revoke update on public.task_labels from authenticated;

-- Same default grants also left TRUNCATE (which ignores RLS), REFERENCES and TRIGGER
-- on the earlier tables. The API can't issue those, but the app never needs them.
revoke truncate, references, trigger on public.tasks, public.labels, public.task_labels, public.task_activity
  from authenticated;

-- ---------------------------------------------------------------------------
-- Activity: record assignments
-- ---------------------------------------------------------------------------
alter table public.task_activity drop constraint if exists task_activity_event_check;
alter table public.task_activity add constraint task_activity_event_check check (event in (
  'created', 'status_changed', 'priority_changed', 'title_changed',
  'due_changed', 'description_changed', 'label_added', 'label_removed',
  'assignee_added', 'assignee_removed'));

create or replace function public.log_task_assignee_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task_id   uuid := coalesce(new.task_id, old.task_id);
  v_member_id uuid := coalesce(new.member_id, old.member_id);
  v_user_id   uuid := coalesce(new.user_id, old.user_id);
  member_name text;
begin
  -- Rows removed by a cascading task or member delete have nothing left to log against.
  if not exists (select 1 from public.tasks where id = v_task_id) then
    return null;
  end if;
  select name into member_name from public.team_members where id = v_member_id;
  if member_name is null then
    return null;
  end if;
  insert into public.task_activity (task_id, user_id, event, to_value)
  values (v_task_id, v_user_id, case when tg_op = 'INSERT' then 'assignee_added' else 'assignee_removed' end, member_name);
  return null;
end;
$$;

drop trigger if exists task_assignees_log_activity on public.task_assignees;
create trigger task_assignees_log_activity
  after insert or delete on public.task_assignees
  for each row execute function public.log_task_assignee_activity();

revoke all on function public.log_task_assignee_activity() from public, anon, authenticated;
