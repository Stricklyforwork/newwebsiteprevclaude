-- Phase 2: lead finder, build queue, login vault, prompt references and images.

-- 1. Lead details on brands (from Google Maps).
alter table public.brands
  add column if not exists phone text,
  add column if not exists address text,
  add column if not exists place_id text,
  add column if not exists rating numeric(2,1),
  add column if not exists review_count integer;
create unique index if not exists brands_workspace_place_uidx on public.brands (workspace_id, place_id) where place_id is not null;

-- Every lead search, for limits and admin counts. Written by the edge function only.
create table if not exists public.lead_searches (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  query text not null,
  results integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.lead_searches enable row level security;
create policy "Members read lead searches" on public.lead_searches for select to authenticated using (private.is_workspace_member(workspace_id));
create index if not exists lead_searches_ws_idx on public.lead_searches (workspace_id, created_at desc);

-- 2. Build queue. Agencies ask, the platform team builds.
create table if not exists public.build_requests (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  status text not null default 'requested' check (status in ('requested', 'building', 'done', 'cancelled')),
  notes text check (char_length(notes) <= 4000),
  project_id uuid references public.projects(id) on delete set null,
  requested_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
alter table public.build_requests enable row level security;
create policy "Members read build requests" on public.build_requests for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members ask for builds" on public.build_requests for insert to authenticated
  with check (private.is_workspace_member(workspace_id) and status = 'requested' and requested_by = (select auth.uid()));
create policy "Platform admins work builds" on public.build_requests for update to authenticated using (private.is_platform_admin()) with check (private.is_platform_admin());
create index if not exists build_requests_status_idx on public.build_requests (status, created_at);

-- Agencies can cancel their own open request.
create or replace function public.cancel_build_request(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.build_requests set status = 'cancelled', updated_at = now()
   where id = p_id and status = 'requested' and private.is_workspace_member(workspace_id);
end;
$$;
revoke execute on function public.cancel_build_request(uuid) from public, anon;
grant execute on function public.cancel_build_request(uuid) to authenticated;

-- 3. Login vault. Passwords live in Supabase Vault, encrypted at rest.
create table if not exists private.vault_grants (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  active boolean not null default true,
  granted_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create or replace function private.can_use_vault(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
    or exists (select 1 from public.workspace_members m where m.workspace_id = ws and m.user_id = (select auth.uid()) and m.role = 'owner')
    or exists (select 1 from private.vault_grants g where g.workspace_id = ws and g.user_id = (select auth.uid()) and g.active);
$$;

create table if not exists public.brand_logins (
  brand_id uuid primary key references public.brands(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  label text not null default 'HighLevel' check (char_length(label) <= 60),
  login_url text check (char_length(login_url) <= 500),
  username text check (char_length(username) <= 200),
  secret_id uuid,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.brand_logins enable row level security;
-- Only people allowed into the vault see even the username. The password needs reveal_brand_password().
create policy "Vault users read logins" on public.brand_logins for select to authenticated using (private.can_use_vault(workspace_id));

create table if not exists public.vault_views (
  id bigint generated always as identity primary key,
  brand_id uuid not null references public.brands(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_name text,
  action text not null check (action in ('viewed', 'changed')),
  created_at timestamptz not null default now()
);
alter table public.vault_views enable row level security;
create policy "Vault users read the log" on public.vault_views for select to authenticated using (private.can_use_vault(workspace_id));

create or replace function private.vault_log(p_brand uuid, p_ws uuid, p_action text)
returns void language sql security definer set search_path = '' as $$
  insert into public.vault_views (brand_id, workspace_id, user_id, user_name, action)
  values (p_brand, p_ws, (select auth.uid()), (select p.full_name from public.profiles p where p.id = (select auth.uid())), p_action);
$$;

create or replace function public.can_use_vault(p_workspace_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.can_use_vault(p_workspace_id);
$$;
revoke execute on function public.can_use_vault(uuid) from public, anon;
grant execute on function public.can_use_vault(uuid) to authenticated;

create or replace function public.save_brand_login(p_brand_id uuid, p_label text, p_login_url text, p_username text, p_password text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_secret uuid;
begin
  select workspace_id into v_ws from public.brands where id = p_brand_id;
  if v_ws is null or not private.can_use_vault(v_ws) then
    raise exception 'You do not have access to this vault';
  end if;
  if p_password is not null and char_length(p_password) > 500 then
    raise exception 'Password is too long';
  end if;
  select secret_id into v_secret from public.brand_logins where brand_id = p_brand_id;
  if p_password is not null and p_password <> '' then
    if v_secret is null then
      v_secret := vault.create_secret(p_password, 'brand-login-' || p_brand_id::text);
    else
      perform vault.update_secret(v_secret, p_password);
    end if;
  end if;
  insert into public.brand_logins (brand_id, workspace_id, label, login_url, username, secret_id, updated_by, updated_at)
  values (p_brand_id, v_ws, coalesce(nullif(trim(p_label), ''), 'HighLevel'), nullif(trim(p_login_url), ''), nullif(trim(p_username), ''), v_secret, auth.uid(), now())
  on conflict (brand_id) do update set label = excluded.label, login_url = excluded.login_url, username = excluded.username,
    secret_id = excluded.secret_id, updated_by = excluded.updated_by, updated_at = now();
  perform private.vault_log(p_brand_id, v_ws, 'changed');
end;
$$;
revoke execute on function public.save_brand_login(uuid, text, text, text, text) from public, anon;
grant execute on function public.save_brand_login(uuid, text, text, text, text) to authenticated;

create or replace function public.reveal_brand_password(p_brand_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_secret uuid;
  v_pw text;
begin
  select workspace_id, secret_id into v_ws, v_secret from public.brand_logins where brand_id = p_brand_id;
  if v_ws is null or not private.can_use_vault(v_ws) then
    raise exception 'You do not have access to this vault';
  end if;
  if v_secret is null then return null; end if;
  select decrypted_secret into v_pw from vault.decrypted_secrets where id = v_secret;
  perform private.vault_log(p_brand_id, v_ws, 'viewed');
  return v_pw;
end;
$$;
revoke execute on function public.reveal_brand_password(uuid) from public, anon;
grant execute on function public.reveal_brand_password(uuid) to authenticated;

-- Owners choose who else opens the vault.
create or replace function public.set_vault_access(p_workspace_id uuid, p_user_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not (private.is_platform_admin() or exists (select 1 from public.workspace_members m where m.workspace_id = p_workspace_id and m.user_id = auth.uid() and m.role = 'owner')) then
    raise exception 'Only the owner changes vault access';
  end if;
  insert into private.vault_grants (workspace_id, user_id, active, granted_by) values (p_workspace_id, p_user_id, p_on, auth.uid())
  on conflict (workspace_id, user_id) do update set active = excluded.active, granted_by = excluded.granted_by;
end;
$$;
revoke execute on function public.set_vault_access(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_vault_access(uuid, uuid, boolean) to authenticated;

-- 4. Prompt references and images.
alter table public.brand_prompts add column if not exists is_reference boolean not null default false;
alter table public.prompt_runs add column if not exists image_paths text[] not null default '{}';

create or replace function public.set_prompt_reference(p_id uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.brand_prompts set is_reference = p_on where id = p_id and private.is_workspace_member(workspace_id);
end;
$$;
revoke execute on function public.set_prompt_reference(uuid, boolean) from public, anon;
grant execute on function public.set_prompt_reference(uuid, boolean) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prompt-images', 'prompt-images', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Files go under <workspace id>/<brand id>/<name>. Members of that agency only.
create policy "Members upload prompt images" on storage.objects for insert to authenticated
  with check (bucket_id = 'prompt-images' and private.is_workspace_member(((storage.foldername(name))[1])::uuid));
create policy "Members read prompt images" on storage.objects for select to authenticated
  using (bucket_id = 'prompt-images' and private.is_workspace_member(((storage.foldername(name))[1])::uuid));

-- 5. The platform team's build queue.
create or replace function public.admin_build_queue()
returns table (id uuid, workspace_id uuid, agency text, brand_id uuid, brand text, website_url text, status text, notes text, created_at timestamptz, prompts integer, has_login boolean, project_id uuid)
language sql stable security definer set search_path = '' as $$
  select r.id, r.workspace_id, w.name, r.brand_id, b.name, b.website_url, r.status, r.notes, r.created_at,
    (select count(*)::int from public.brand_prompts p where p.brand_id = r.brand_id),
    exists (select 1 from public.brand_logins l where l.brand_id = r.brand_id),
    r.project_id
  from public.build_requests r
  join public.workspaces w on w.id = r.workspace_id
  join public.brands b on b.id = r.brand_id
  where private.is_platform_admin()
  order by (r.status in ('requested', 'building')) desc, r.created_at;
$$;
revoke execute on function public.admin_build_queue() from public, anon;
grant execute on function public.admin_build_queue() to authenticated;
