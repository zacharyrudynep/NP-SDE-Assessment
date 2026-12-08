-- local_supabase_shim.sql
-- ONLY for running the RLS test against a plain local Postgres (no Supabase).
-- Recreates the small slice of Supabase that the migration depends on:
-- the anon/authenticated roles, Supabase's default table grants, auth.users
-- and auth.uid(). Never run this against a real Supabase project.

create role anon nologin noinherit;
create role authenticated nologin noinherit;

create schema auth;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;

create table auth.users (
  id uuid primary key,
  aud varchar(255),
  role varchar(255),
  is_anonymous boolean not null default false,
  created_at timestamptz,
  updated_at timestamptz
);

-- Same definition Supabase uses.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (current_setting('request.jwt.claims', true)::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;

-- Supabase grants every new public table to anon and authenticated by default;
-- the migration must lock this down itself.
alter default privileges in schema public grant all on tables to anon, authenticated;
