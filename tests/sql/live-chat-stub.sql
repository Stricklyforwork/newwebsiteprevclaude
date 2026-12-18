-- Minimal stand-in for the Supabase pieces the live chat migration needs, for a local Postgres.
-- Run: psql -f tests/sql/live-chat-stub.sql, then the migration, then live-chat-permissions.sql.
create role anon nologin; create role authenticated nologin;
create schema auth; create schema private;
grant usage on schema private, public, auth to anon, authenticated;
create table auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table public.profiles (id uuid primary key references auth.users, full_name text);
create table public.workspaces (id uuid primary key, name text);
create table public.workspace_members (workspace_id uuid, user_id uuid);
create table private.platform_admins (user_id uuid primary key);
create or replace function private.is_platform_admin() returns boolean language sql stable security definer set search_path='' as $$ select exists (select 1 from private.platform_admins a where a.user_id = auth.uid()) $$;
create or replace function private.is_workspace_member(ws uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists (select 1 from public.workspace_members m where m.workspace_id = ws and m.user_id = auth.uid()) or private.is_platform_admin() $$;
create table public.brands (id uuid primary key, workspace_id uuid references public.workspaces, name text, unique (id, workspace_id));
create table public.projects (id uuid primary key, workspace_id uuid, brand_id uuid, unique(id, workspace_id));
create table public.previews (id uuid primary key, workspace_id uuid, project_id uuid, share_slug text, status text, unique (id, workspace_id));
grant all on all tables in schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
-- seed: two agencies
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-0000000000ad');
insert into public.profiles values ('00000000-0000-0000-0000-00000000000a','Dillon Smith'),('00000000-0000-0000-0000-00000000000b','Bea Other');
insert into public.workspaces values ('10000000-0000-0000-0000-000000000001','Call Dillon'),('10000000-0000-0000-0000-000000000002','Other agency');
insert into public.workspace_members values ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-00000000000a'),('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-00000000000b');
insert into private.platform_admins values ('00000000-0000-0000-0000-0000000000ad');
insert into public.brands values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','DJ Gallery'),('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Other brand');
insert into public.projects values ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001'),('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002');
insert into public.previews values ('40000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','djgallery1','published'),('40000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000002','otherslug1','published');
