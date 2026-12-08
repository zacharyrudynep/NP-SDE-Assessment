-- 0001_tasks.sql
-- Tasks table for the Kanban board, owned by Supabase (anonymous) auth users.
-- Run once in the Supabase SQL editor, or with `supabase db push`.

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null
              check (char_length(btrim(title)) between 1 and 200),
  description text
              check (description is null or char_length(description) <= 5000),
  status      text not null default 'todo'
              check (status in ('todo', 'in_progress', 'in_review', 'done')),
  priority    text not null default 'normal'
              check (priority in ('low', 'normal', 'high')),
  due_date    date,
  -- Sort order inside a column. Fractional values let a drop land between two
  -- cards without renumbering the whole column.
  position    double precision not null default 0,
  user_id     uuid not null default auth.uid()
              references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.tasks is 'Kanban tasks. Each row belongs to one (anonymous) auth user; access is enforced by RLS.';

-- Board query: all of my tasks, grouped by column, in order.
create index if not exists tasks_user_status_position_idx
  on public.tasks (user_id, status, position);

-- ---------------------------------------------------------------------------
-- Timestamps: updated_at is always server time; created_at cannot be rewritten.
-- ---------------------------------------------------------------------------
create or replace function public.tasks_set_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_set_timestamps on public.tasks;
create trigger tasks_set_timestamps
  before insert or update on public.tasks
  for each row execute function public.tasks_set_timestamps();

-- ---------------------------------------------------------------------------
-- Privileges: signed-out requests (anon role) get nothing at all.
-- Anonymous guests sign in, so they use the `authenticated` role.
-- ---------------------------------------------------------------------------
revoke all on public.tasks from anon;
revoke all on public.tasks from public;
grant select, insert, update, delete on public.tasks to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security: one policy per operation, ownership = auth.uid().
-- `(select auth.uid())` is evaluated once per statement instead of per row.
-- ---------------------------------------------------------------------------
alter table public.tasks enable row level security;

drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)       -- can only target own rows
  with check ((select auth.uid()) = user_id); -- and cannot hand them to someone else

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);
