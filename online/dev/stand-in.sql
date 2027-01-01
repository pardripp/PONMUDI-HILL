-- The few parts of Supabase that setup.sql relies on, for testing on a plain Postgres. Never run this on a real project.
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth; create schema realtime; grant usage on schema auth, realtime, public to anon, authenticated;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
create function auth.uid() returns uuid language sql stable as $$ select nullif(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub', '')::uuid $$;
create table realtime.messages (id bigserial, topic text, extension text, payload jsonb); alter table realtime.messages enable row level security;
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '') $$;
grant select, insert on realtime.messages to anon, authenticated; grant usage on all sequences in schema realtime to authenticated, anon;
alter default privileges in schema public grant all on functions to anon, authenticated; alter default privileges in schema public grant all on tables to anon, authenticated;
