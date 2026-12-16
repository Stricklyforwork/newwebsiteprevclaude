-- Foundation schema: workspaces (agencies), brands (customers), projects, previews.
-- Every row carries workspace_id. Row Level Security limits each user to the
-- workspaces they belong to, so agencies never see each other's data.

create type public.workspace_role as enum ('owner', 'admin', 'member');
create type public.project_status as enum ('draft', 'in_review', 'sent', 'negotiating', 'won', 'lost', 'archived');
create type public.preview_status as enum ('draft', 'published', 'archived');

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  owner_id uuid not null references auth.users(id) on delete restrict,
  logo_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index workspace_members_user_idx on public.workspace_members(user_id);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  website_url text,
  logo_url text,
  primary_color text,
  tags text[] not null default '{}',
  is_favorite boolean not null default false,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id)
);
create index brands_workspace_idx on public.brands(workspace_id);

-- Composite foreign keys keep a project in the same workspace as its brand.
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  status public.project_status not null default 'draft',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, workspace_id),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index projects_workspace_idx on public.projects(workspace_id);
create index projects_brand_idx on public.projects(brand_id);

-- A project holds one or more previews (main concept, alternatives).
-- settings (jsonb) will hold the Preview Studio configuration.
create table public.previews (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  project_id uuid not null,
  label text not null default 'Main concept',
  website_url text not null,
  page_title text,
  favicon_url text,
  embed_compatible boolean,
  status public.preview_status not null default 'draft',
  share_slug text unique,
  settings jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, workspace_id) references public.projects(id, workspace_id) on delete cascade
);
create index previews_workspace_idx on public.previews(workspace_id);
create index previews_project_idx on public.previews(project_id);

create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();
create trigger workspaces_updated before update on public.workspaces for each row execute function public.set_updated_at();
create trigger brands_updated before update on public.brands for each row execute function public.set_updated_at();
create trigger projects_updated before update on public.projects for each row execute function public.set_updated_at();
create trigger previews_updated before update on public.previews for each row execute function public.set_updated_at();

create or replace function public.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  );
$$;

create or replace function public.is_workspace_admin(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  );
$$;

revoke execute on function public.is_workspace_member(uuid) from public, anon;
revoke execute on function public.is_workspace_admin(uuid) from public, anon;
grant execute on function public.is_workspace_member(uuid) to authenticated;
grant execute on function public.is_workspace_admin(uuid) to authenticated;

-- New sign-up: create a profile, a starter workspace and an owner membership.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  ws_id uuid;
  display_name text;
begin
  display_name := coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1));
  insert into public.profiles (id, full_name) values (new.id, display_name);
  insert into public.workspaces (name, owner_id)
    values (coalesce(new.raw_user_meta_data->>'workspace_name', display_name || '''s Agency'), new.id)
    returning id into ws_id;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws_id, new.id, 'owner');
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.brands enable row level security;
alter table public.projects enable row level security;
alter table public.previews enable row level security;

create policy "Own profile readable" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "Own profile editable" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Members read workspace" on public.workspaces for select to authenticated using (public.is_workspace_member(id));
create policy "Users create own workspace" on public.workspaces for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "Admins update workspace" on public.workspaces for update to authenticated using (public.is_workspace_admin(id)) with check (public.is_workspace_admin(id));
create policy "Owner deletes workspace" on public.workspaces for delete to authenticated using (owner_id = (select auth.uid()));

create policy "Members read membership" on public.workspace_members for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Admins add members" on public.workspace_members for insert to authenticated
  with check (
    public.is_workspace_admin(workspace_id)
    or (user_id = (select auth.uid()) and role = 'owner'
        and exists (select 1 from public.workspaces w where w.id = workspace_id and w.owner_id = (select auth.uid())))
  );
create policy "Admins change members" on public.workspace_members for update to authenticated using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));
create policy "Admins remove members" on public.workspace_members for delete to authenticated using (public.is_workspace_admin(workspace_id));

create policy "Members read brands" on public.brands for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Members add brands" on public.brands for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy "Members edit brands" on public.brands for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "Members delete brands" on public.brands for delete to authenticated using (public.is_workspace_member(workspace_id));

create policy "Members read projects" on public.projects for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Members add projects" on public.projects for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy "Members edit projects" on public.projects for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "Members delete projects" on public.projects for delete to authenticated using (public.is_workspace_member(workspace_id));

create policy "Members read previews" on public.previews for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "Members add previews" on public.previews for insert to authenticated with check (public.is_workspace_member(workspace_id));
create policy "Members edit previews" on public.previews for update to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "Members delete previews" on public.previews for delete to authenticated using (public.is_workspace_member(workspace_id));
