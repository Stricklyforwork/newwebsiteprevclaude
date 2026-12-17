-- Phase 1: agencies, roles, a platform admin layer, and the layered website prompts.
-- Adds only. Existing workspaces are the agencies; their owners stay Owner.

-- 1. Roles: admin becomes Manager, member becomes Salesperson.
alter type public.workspace_role rename value 'admin' to 'manager';
alter type public.workspace_role rename value 'member' to 'salesperson';
alter table public.workspace_members alter column role set default 'salesperson';

-- 2. Platform admins (us). Added by hand, never from the app.
create table if not exists private.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table private.platform_admins enable row level security;

create or replace function private.is_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.platform_admins a where a.user_id = (select auth.uid()));
$$;
revoke execute on function private.is_platform_admin() from public, anon;
grant execute on function private.is_platform_admin() to authenticated;

-- The app asks this to show the admin menu. It reveals nothing else.
create or replace function public.am_platform_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin();
$$;
revoke execute on function public.am_platform_admin() from public, anon;
grant execute on function public.am_platform_admin() to authenticated;

-- Platform admins see every agency, one layer above the agencies.
create or replace function private.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  ) or private.is_platform_admin();
$$;

create or replace function private.is_workspace_admin(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = ws and m.user_id = (select auth.uid())
      and m.role in ('owner', 'manager')
  ) or private.is_platform_admin();
$$;

-- 3. Agency account fields. Only platform admins change billing fields.
alter table public.workspaces
  add column if not exists billing_status text not null default 'pending' check (billing_status in ('paid', 'unpaid', 'pending')),
  add column if not exists plan text not null default 'standard' check (plan in ('standard', 'prompt_studio')),
  add column if not exists pitch_limit integer check (pitch_limit is null or pitch_limit >= 0),
  add column if not exists prompt_guide text not null default '' check (char_length(prompt_guide) <= 20000);

create or replace function private.guard_agency_billing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_platform_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.billing_status := 'pending';
    new.plan := 'standard';
    new.pitch_limit := null;
  else
    new.billing_status := old.billing_status;
    new.plan := old.plan;
    new.pitch_limit := old.pitch_limit;
  end if;
  return new;
end $$;
revoke execute on function private.guard_agency_billing() from public, anon, authenticated;

create trigger workspaces_guard_billing before insert or update on public.workspaces
  for each row execute function private.guard_agency_billing();

-- 4. Prompt layers.
-- Layer 1: the foundation prompt. Each save is a new version; the newest is live.
create table if not exists public.prompt_foundation (
  id uuid primary key default gen_random_uuid(),
  body text not null check (char_length(body) between 1 and 60000),
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.prompt_foundation enable row level security;
create policy "Platform admins read foundation" on public.prompt_foundation for select to authenticated using (private.is_platform_admin());
create policy "Platform admins add foundation" on public.prompt_foundation for insert to authenticated with check (private.is_platform_admin());

-- Layer 2: industry style guides. Every signed-in agency reads them to pick one.
create table if not exists public.style_guides (
  id uuid primary key default gen_random_uuid(),
  industry text not null check (char_length(industry) between 1 and 80),
  name text not null check (char_length(name) between 1 and 120),
  body text not null default '' check (char_length(body) <= 30000),
  tags text[] not null default '{}',
  archived boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger style_guides_updated before update on public.style_guides for each row execute function public.set_updated_at();
alter table public.style_guides enable row level security;
create policy "Signed-in users read style guides" on public.style_guides for select to authenticated using (true);
create policy "Platform admins add style guides" on public.style_guides for insert to authenticated with check (private.is_platform_admin());
create policy "Platform admins edit style guides" on public.style_guides for update to authenticated using (private.is_platform_admin()) with check (private.is_platform_admin());

-- Layer 3 is workspaces.prompt_guide. Layer 4 is the read of the current site, stored with each run.
create table if not exists public.brand_prompts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  run_id uuid not null,
  variant text not null check (variant in ('A', 'B', 'C')),
  title text not null default '',
  body text not null check (char_length(body) <= 60000),
  style_guide_id uuid references public.style_guides(id) on delete set null,
  site_url text,
  brief text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index if not exists brand_prompts_brand_idx on public.brand_prompts(brand_id, created_at desc);
create index if not exists brand_prompts_ws_idx on public.brand_prompts(workspace_id, created_at desc);
alter table public.brand_prompts enable row level security;
create policy "Members read prompts" on public.brand_prompts for select to authenticated using (private.is_workspace_member(workspace_id));
-- Rows are written by the write-prompts function with the service role, after it checks membership.

-- 5. The admin's agency table.
create or replace function public.admin_agencies()
returns table (
  id uuid, name text, logo_url text, billing_status text, plan text, pitch_limit integer,
  created_at timestamptz, owner_name text, users integer, salespeople integer,
  brands integer, projects integer, previews integer, prompt_runs_month integer, last_activity timestamptz
)
language sql stable security definer set search_path = '' as $$
  select w.id, w.name, w.logo_url, w.billing_status, w.plan, w.pitch_limit, w.created_at,
    (select p.full_name from public.profiles p where p.id = w.owner_id),
    (select count(*)::int from public.workspace_members m where m.workspace_id = w.id),
    (select count(*)::int from public.workspace_members m where m.workspace_id = w.id and m.role = 'salesperson'),
    (select count(*)::int from public.brands b where b.workspace_id = w.id),
    (select count(*)::int from public.projects pr where pr.workspace_id = w.id),
    (select count(*)::int from public.previews v where v.workspace_id = w.id),
    (select count(distinct bp.run_id)::int from public.brand_prompts bp where bp.workspace_id = w.id and bp.created_at >= date_trunc('month', now())),
    greatest(w.updated_at, (select max(v.updated_at) from public.previews v where v.workspace_id = w.id))
  from public.workspaces w
  where private.is_platform_admin()
  order by w.created_at;
$$;
revoke execute on function public.admin_agencies() from public, anon;
grant execute on function public.admin_agencies() to authenticated;
