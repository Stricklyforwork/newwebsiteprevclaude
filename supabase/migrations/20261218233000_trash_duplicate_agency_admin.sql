-- Trash, restore, duplicate and agency management.
-- Adds only. Nothing existing is removed: delete moves an item to Trash, and only a
-- platform admin empties Trash for good.
--
-- Who does what:
--   Platform admins: everything in every agency, including create, rename, owner change,
--     trash, restore, and permanent delete. Copy projects and brands across agencies.
--   Agency owners and managers: trash and restore brands, projects and previews.
--   Salespeople: create, edit and duplicate, but not trash.

-- 1. Trash columns. One trash action stamps the item and everything under it with the
--    same deleted_at, so a restore brings back exactly what went in together.
alter table public.workspaces add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references auth.users(id) on delete set null;
alter table public.brands add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references auth.users(id) on delete set null;
alter table public.projects add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references auth.users(id) on delete set null;
alter table public.previews add column if not exists deleted_at timestamptz, add column if not exists deleted_by uuid references auth.users(id) on delete set null,
  add column if not exists status_before_trash public.preview_status;

create index if not exists workspaces_trash_idx on public.workspaces(deleted_at) where deleted_at is not null;
create index if not exists brands_trash_idx on public.brands(workspace_id, deleted_at) where deleted_at is not null;
create index if not exists projects_trash_idx on public.projects(workspace_id, deleted_at) where deleted_at is not null;
create index if not exists previews_trash_idx on public.previews(workspace_id, deleted_at) where deleted_at is not null;

-- 2. A trashed agency is closed to its own team. Platform admins still see it.
create or replace function private.is_workspace_member(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id and w.deleted_at is null
    where m.workspace_id = ws and m.user_id = (select auth.uid())
  ) or private.is_platform_admin();
$$;

create or replace function private.is_workspace_admin(ws uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    join public.workspaces w on w.id = m.workspace_id and w.deleted_at is null
    where m.workspace_id = ws and m.user_id = (select auth.uid())
      and m.role in ('owner', 'manager')
  ) or private.is_platform_admin();
$$;

-- 3. Trash fields change only through the functions below.
create or replace function private.guard_trash_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.trash_op', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.deleted_at := null;
    new.deleted_by := null;
  else
    new.deleted_at := old.deleted_at;
    new.deleted_by := old.deleted_by;
  end if;
  return new;
end $$;
revoke execute on function private.guard_trash_fields() from public, anon, authenticated;

drop trigger if exists workspaces_guard_trash on public.workspaces;
create trigger workspaces_guard_trash before insert or update on public.workspaces for each row execute function private.guard_trash_fields();
drop trigger if exists brands_guard_trash on public.brands;
create trigger brands_guard_trash before insert or update on public.brands for each row execute function private.guard_trash_fields();
drop trigger if exists projects_guard_trash on public.projects;
create trigger projects_guard_trash before insert or update on public.projects for each row execute function private.guard_trash_fields();
drop trigger if exists previews_guard_trash on public.previews;
create trigger previews_guard_trash before insert or update on public.previews for each row execute function private.guard_trash_fields();

-- A trashed preview cannot be published again until it is restored.
create or replace function private.guard_trashed_preview()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.trash_op', true), '') <> 'on' and old.deleted_at is not null and new.status = 'published' then
    raise exception 'Restore this preview from Trash before sharing it';
  end if;
  return new;
end $$;
revoke execute on function private.guard_trashed_preview() from public, anon, authenticated;
drop trigger if exists previews_guard_trashed on public.previews;
create trigger previews_guard_trashed before update on public.previews for each row execute function private.guard_trashed_preview();

-- 4. Permanent delete: platform admins only. Agencies use Trash.
drop policy if exists "Members delete brands" on public.brands;
drop policy if exists "Members delete projects" on public.projects;
drop policy if exists "Members delete previews" on public.previews;
drop policy if exists "Owner deletes workspace" on public.workspaces;
create policy "Platform admins delete brands" on public.brands for delete to authenticated using (private.is_platform_admin() and deleted_at is not null);
create policy "Platform admins delete projects" on public.projects for delete to authenticated using (private.is_platform_admin() and deleted_at is not null);
create policy "Platform admins delete previews" on public.previews for delete to authenticated using (private.is_platform_admin() and deleted_at is not null);
create policy "Platform admins delete workspaces" on public.workspaces for delete to authenticated using (private.is_platform_admin() and deleted_at is not null);

-- 5. Move to Trash. p_kind is agency, brand, project or preview.
create or replace function public.move_to_trash(p_kind text, p_id uuid)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_at timestamptz := clock_timestamp();
  v_by uuid := (select auth.uid());
begin
  if p_kind = 'agency' then
    if not private.is_platform_admin() then raise exception 'Only platform admins move an agency to Trash'; end if;
    select id into v_ws from public.workspaces where id = p_id and deleted_at is null;
  elsif p_kind = 'brand' then
    select workspace_id into v_ws from public.brands where id = p_id and deleted_at is null;
  elsif p_kind = 'project' then
    select workspace_id into v_ws from public.projects where id = p_id and deleted_at is null;
  elsif p_kind = 'preview' then
    select workspace_id into v_ws from public.previews where id = p_id and deleted_at is null;
  else
    raise exception 'Unknown kind %', p_kind;
  end if;
  if v_ws is null or not private.is_workspace_member(v_ws) then raise exception 'Not found or already in Trash'; end if;
  if not private.is_workspace_admin(v_ws) then raise exception 'Only owners and managers move items to Trash'; end if;

  perform set_config('app.trash_op', 'on', true);

  if p_kind = 'agency' then
    update public.workspaces set deleted_at = v_at, deleted_by = v_by where id = p_id;
    update public.brands set deleted_at = v_at, deleted_by = v_by where workspace_id = p_id and deleted_at is null;
    update public.projects set deleted_at = v_at, deleted_by = v_by where workspace_id = p_id and deleted_at is null;
    update public.previews set deleted_at = v_at, deleted_by = v_by, status_before_trash = status, status = case when status = 'published' then 'archived'::public.preview_status else status end
      where workspace_id = p_id and deleted_at is null;
  elsif p_kind = 'brand' then
    update public.brands set deleted_at = v_at, deleted_by = v_by where id = p_id;
    update public.projects set deleted_at = v_at, deleted_by = v_by where brand_id = p_id and deleted_at is null;
    update public.previews v set deleted_at = v_at, deleted_by = v_by, status_before_trash = v.status, status = case when v.status = 'published' then 'archived'::public.preview_status else v.status end
      from public.projects p where p.id = v.project_id and p.brand_id = p_id and v.deleted_at is null;
  elsif p_kind = 'project' then
    update public.projects set deleted_at = v_at, deleted_by = v_by where id = p_id;
    update public.previews set deleted_at = v_at, deleted_by = v_by, status_before_trash = status, status = case when status = 'published' then 'archived'::public.preview_status else status end
      where project_id = p_id and deleted_at is null;
  else
    update public.previews set deleted_at = v_at, deleted_by = v_by, status_before_trash = status, status = case when status = 'published' then 'archived'::public.preview_status else status end
      where id = p_id;
  end if;

  perform set_config('app.trash_op', '', true);
  return v_at;
end $$;
revoke execute on function public.move_to_trash(text, uuid) from public, anon;
grant execute on function public.move_to_trash(text, uuid) to authenticated;

-- 6. Restore. Brings back the item and everything trashed with it. Restoring something
--    whose parent is still in Trash restores the parent too, so nothing is orphaned.
create or replace function public.restore_from_trash(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_ws uuid;
  v_at timestamptz;
  v_brand uuid;
  v_project uuid;
begin
  if p_kind = 'agency' then
    if not private.is_platform_admin() then raise exception 'Only platform admins restore an agency'; end if;
    select id, deleted_at into v_ws, v_at from public.workspaces where id = p_id;
  elsif p_kind = 'brand' then
    select workspace_id, deleted_at into v_ws, v_at from public.brands where id = p_id;
  elsif p_kind = 'project' then
    select workspace_id, deleted_at, brand_id into v_ws, v_at, v_brand from public.projects where id = p_id;
  elsif p_kind = 'preview' then
    select workspace_id, deleted_at, project_id into v_ws, v_at, v_project from public.previews where id = p_id;
  else
    raise exception 'Unknown kind %', p_kind;
  end if;
  if v_ws is null or v_at is null or not private.is_workspace_member(v_ws) then raise exception 'Not found in Trash'; end if;
  if not private.is_workspace_admin(v_ws) then raise exception 'Only owners and managers restore items'; end if;
  if p_kind <> 'agency' and exists (select 1 from public.workspaces w where w.id = v_ws and w.deleted_at is not null) then
    raise exception 'This agency is in Trash. Restore the agency first';
  end if;

  perform set_config('app.trash_op', 'on', true);

  if p_kind = 'agency' then
    update public.workspaces set deleted_at = null, deleted_by = null where id = p_id;
    update public.brands set deleted_at = null, deleted_by = null where workspace_id = p_id and deleted_at = v_at;
    update public.projects set deleted_at = null, deleted_by = null where workspace_id = p_id and deleted_at = v_at;
    update public.previews set deleted_at = null, deleted_by = null, status = coalesce(status_before_trash, status), status_before_trash = null
      where workspace_id = p_id and deleted_at = v_at;
  elsif p_kind = 'brand' then
    update public.brands set deleted_at = null, deleted_by = null where id = p_id;
    update public.projects set deleted_at = null, deleted_by = null where brand_id = p_id and deleted_at = v_at;
    update public.previews v set deleted_at = null, deleted_by = null, status = coalesce(v.status_before_trash, v.status), status_before_trash = null
      from public.projects p where p.id = v.project_id and p.brand_id = p_id and v.deleted_at = v_at;
  elsif p_kind = 'project' then
    update public.brands set deleted_at = null, deleted_by = null where id = v_brand and deleted_at is not null;
    update public.projects set deleted_at = null, deleted_by = null where id = p_id;
    update public.previews set deleted_at = null, deleted_by = null, status = coalesce(status_before_trash, status), status_before_trash = null
      where project_id = p_id and deleted_at = v_at;
  else
    select brand_id into v_brand from public.projects where id = v_project;
    update public.brands set deleted_at = null, deleted_by = null where id = v_brand and deleted_at is not null;
    update public.projects set deleted_at = null, deleted_by = null where id = v_project and deleted_at is not null;
    update public.previews set deleted_at = null, deleted_by = null, status = coalesce(status_before_trash, status), status_before_trash = null
      where id = p_id;
  end if;

  perform set_config('app.trash_op', '', true);
end $$;
revoke execute on function public.restore_from_trash(text, uuid) from public, anon;
grant execute on function public.restore_from_trash(text, uuid) to authenticated;

-- 7. What is in Trash. Shows only the item someone trashed, not the children that went with it.
create or replace function public.list_trash(p_workspace_id uuid default null)
returns table (kind text, id uuid, workspace_id uuid, agency_name text, name text, detail text, deleted_at timestamptz, deleted_by_name text, items integer)
language sql stable security definer set search_path = '' as $$
  select * from (
    select 'agency'::text, w.id, w.id, w.name, w.name,
      (select count(*)::text from public.brands b where b.workspace_id = w.id and b.deleted_at = w.deleted_at) || ' brands',
      w.deleted_at, (select p.full_name from public.profiles p where p.id = w.deleted_by),
      (select count(*)::int from public.projects pr where pr.workspace_id = w.id and pr.deleted_at = w.deleted_at)
    from public.workspaces w
    where w.deleted_at is not null and private.is_platform_admin() and p_workspace_id is null
    union all
    select 'brand', b.id, b.workspace_id, w.name, b.name, coalesce(b.website_url, ''),
      b.deleted_at, (select p.full_name from public.profiles p where p.id = b.deleted_by),
      (select count(*)::int from public.projects pr where pr.brand_id = b.id and pr.deleted_at = b.deleted_at)
    from public.brands b join public.workspaces w on w.id = b.workspace_id
    where b.deleted_at is not null and w.deleted_at is null
      and (p_workspace_id is null or b.workspace_id = p_workspace_id) and private.is_workspace_member(b.workspace_id)
    union all
    select 'project', pr.id, pr.workspace_id, w.name, pr.name, b.name,
      pr.deleted_at, (select p.full_name from public.profiles p where p.id = pr.deleted_by),
      (select count(*)::int from public.previews v where v.project_id = pr.id and v.deleted_at = pr.deleted_at)
    from public.projects pr join public.brands b on b.id = pr.brand_id join public.workspaces w on w.id = pr.workspace_id
    where pr.deleted_at is not null and w.deleted_at is null and (b.deleted_at is null or b.deleted_at <> pr.deleted_at)
      and (p_workspace_id is null or pr.workspace_id = p_workspace_id) and private.is_workspace_member(pr.workspace_id)
    union all
    select 'preview', v.id, v.workspace_id, w.name, v.label, pr.name || ' · ' || v.website_url,
      v.deleted_at, (select p.full_name from public.profiles p where p.id = v.deleted_by), 1
    from public.previews v join public.projects pr on pr.id = v.project_id join public.workspaces w on w.id = v.workspace_id
    where v.deleted_at is not null and w.deleted_at is null and (pr.deleted_at is null or pr.deleted_at <> v.deleted_at)
      and (p_workspace_id is null or v.workspace_id = p_workspace_id) and private.is_workspace_member(v.workspace_id)
  ) t
  order by 7 desc;
$$;
revoke execute on function public.list_trash(uuid) from public, anon;
grant execute on function public.list_trash(uuid) to authenticated;

-- 8. Delete forever. Platform admins only, and only from Trash.
create or replace function public.purge_from_trash(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_n integer;
begin
  if not private.is_platform_admin() then raise exception 'Only platform admins delete permanently'; end if;
  if p_kind = 'agency' then
    delete from public.workspaces where id = p_id and deleted_at is not null;
  elsif p_kind = 'brand' then
    delete from public.brands where id = p_id and deleted_at is not null;
  elsif p_kind = 'project' then
    delete from public.projects where id = p_id and deleted_at is not null;
  elsif p_kind = 'preview' then
    delete from public.previews where id = p_id and deleted_at is not null;
  else
    raise exception 'Unknown kind %', p_kind;
  end if;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Move it to Trash first'; end if;
end $$;
revoke execute on function public.purge_from_trash(text, uuid) from public, anon;
grant execute on function public.purge_from_trash(text, uuid) to authenticated;

-- 9. Duplicate. Copies the setup (Studio design, offers, pricing, brand kit, contacts),
--    never customer activity (views, comments, approvals, emails, chat). Copies start as
--    drafts with the share link off. Copying into another agency is for platform admins.
create or replace function private.copy_project(p_project uuid, p_brand uuid, p_ws uuid, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_new uuid := gen_random_uuid();
  v_by uuid := (select auth.uid());
begin
  insert into public.projects
  select (jsonb_populate_record(null::public.projects, to_jsonb(p) || jsonb_build_object(
    'id', v_new, 'workspace_id', p_ws, 'brand_id', p_brand, 'name', left(coalesce(p_name, p.name), 200),
    'status', 'draft', 'created_by', v_by, 'created_at', now(), 'updated_at', now(), 'deleted_at', null, 'deleted_by', null))).*
  from public.projects p where p.id = p_project;

  insert into public.previews
  select (jsonb_populate_record(null::public.previews, to_jsonb(v) || jsonb_build_object(
    'id', gen_random_uuid(), 'workspace_id', p_ws, 'project_id', v_new, 'status', 'draft',
    'share_slug', substr(replace(gen_random_uuid()::text, '-', ''), 1, 12), 'published_at', null,
    'created_by', v_by, 'created_at', now(), 'updated_at', now(), 'deleted_at', null, 'deleted_by', null, 'status_before_trash', null))).*
  from public.previews v where v.project_id = p_project and v.deleted_at is null
  order by v.created_at;
  return v_new;
end $$;
revoke execute on function private.copy_project(uuid, uuid, uuid, text) from public, anon, authenticated;

create or replace function public.duplicate_project(p_project_id uuid, p_target_brand_id uuid default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_src public.projects;
  v_brand uuid;
  v_ws uuid;
  v_new uuid;
begin
  select * into v_src from public.projects where id = p_project_id and deleted_at is null;
  if v_src.id is null or not private.is_workspace_member(v_src.workspace_id) then raise exception 'Project not found'; end if;
  v_brand := coalesce(p_target_brand_id, v_src.brand_id);
  select workspace_id into v_ws from public.brands where id = v_brand and deleted_at is null;
  if v_ws is null or not private.is_workspace_member(v_ws) then raise exception 'Brand not found'; end if;
  if v_ws <> v_src.workspace_id and not private.is_platform_admin() then
    raise exception 'Only platform admins copy projects between agencies';
  end if;
  v_new := private.copy_project(p_project_id, v_brand, v_ws,
    coalesce(nullif(trim(p_name), ''), case when v_brand = v_src.brand_id then v_src.name || ' (copy)' else v_src.name end));
  return v_new;
end $$;
revoke execute on function public.duplicate_project(uuid, uuid, text) from public, anon;
grant execute on function public.duplicate_project(uuid, uuid, text) to authenticated;

create or replace function public.duplicate_brand(p_brand_id uuid, p_target_workspace_id uuid default null, p_name text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_src public.brands;
  v_ws uuid;
  v_new uuid := gen_random_uuid();
  v_by uuid := (select auth.uid());
  r record;
begin
  select * into v_src from public.brands where id = p_brand_id and deleted_at is null;
  if v_src.id is null or not private.is_workspace_member(v_src.workspace_id) then raise exception 'Brand not found'; end if;
  v_ws := coalesce(p_target_workspace_id, v_src.workspace_id);
  if not exists (select 1 from public.workspaces w where w.id = v_ws and w.deleted_at is null) or not private.is_workspace_member(v_ws) then
    raise exception 'Agency not found';
  end if;
  if v_ws <> v_src.workspace_id and not private.is_platform_admin() then
    raise exception 'Only platform admins copy brands between agencies';
  end if;

  -- place_id is unique per agency, so a copy in the same agency leaves it off.
  insert into public.brands
  select (jsonb_populate_record(null::public.brands, to_jsonb(b) || jsonb_build_object(
    'id', v_new, 'workspace_id', v_ws,
    'name', left(coalesce(nullif(trim(p_name), ''), case when v_ws = b.workspace_id then b.name || ' (copy)' else b.name end), 200),
    'is_favorite', false, 'created_by', v_by, 'created_at', now(), 'updated_at', now(), 'deleted_at', null, 'deleted_by', null)
    || case when v_ws = b.workspace_id or exists (select 1 from public.brands x where x.workspace_id = v_ws and x.place_id = b.place_id)
         then jsonb_build_object('place_id', null) else '{}'::jsonb end)).*
  from public.brands b where b.id = p_brand_id;

  insert into public.contacts
  select (jsonb_populate_record(null::public.contacts, to_jsonb(c) || jsonb_build_object(
    'id', gen_random_uuid(), 'workspace_id', v_ws, 'brand_id', v_new, 'created_by', v_by, 'created_at', now(), 'updated_at', now()))).*
  from public.contacts c where c.brand_id = p_brand_id;

  for r in select id, name from public.projects where brand_id = p_brand_id and deleted_at is null order by created_at loop
    perform private.copy_project(r.id, v_new, v_ws, r.name);
  end loop;
  return v_new;
end $$;
revoke execute on function public.duplicate_brand(uuid, uuid, text) from public, anon;
grant execute on function public.duplicate_brand(uuid, uuid, text) to authenticated;

-- 10. Agency management for platform admins.
create or replace function public.admin_create_agency(p_name text, p_owner_email text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_ws uuid;
begin
  if not private.is_platform_admin() then raise exception 'not allowed'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Give the agency a name'; end if;
  if nullif(trim(p_owner_email), '') is not null then
    select id into v_owner from auth.users where lower(email) = lower(trim(p_owner_email));
    if v_owner is null then raise exception 'No account uses %. Ask them to sign up first, or leave the owner empty and change it later', trim(p_owner_email); end if;
  else
    v_owner := (select auth.uid());
  end if;
  insert into public.workspaces (name, owner_id) values (left(trim(p_name), 120), v_owner) returning id into v_ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (v_ws, v_owner, 'owner')
    on conflict do nothing;
  return v_ws;
end $$;
revoke execute on function public.admin_create_agency(text, text) from public, anon;
grant execute on function public.admin_create_agency(text, text) to authenticated;

create or replace function public.admin_set_agency_owner(p_workspace_id uuid, p_owner_email text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_old uuid;
begin
  if not private.is_platform_admin() then raise exception 'not allowed'; end if;
  select id into v_owner from auth.users where lower(email) = lower(trim(p_owner_email));
  if v_owner is null then raise exception 'No account uses %. Ask them to sign up first', trim(p_owner_email); end if;
  select owner_id into v_old from public.workspaces where id = p_workspace_id;
  if v_old is null then raise exception 'Agency not found'; end if;
  update public.workspaces set owner_id = v_owner where id = p_workspace_id;
  -- The old owner stays on the team as a manager.
  update public.workspace_members set role = 'manager' where workspace_id = p_workspace_id and user_id = v_old and v_old <> v_owner;
  insert into public.workspace_members (workspace_id, user_id, role) values (p_workspace_id, v_owner, 'owner')
    on conflict (workspace_id, user_id) do update set role = 'owner';
end $$;
revoke execute on function public.admin_set_agency_owner(uuid, text) from public, anon;
grant execute on function public.admin_set_agency_owner(uuid, text) to authenticated;

-- The admin agency table now leaves out Trash and counts only live brands and projects.
drop function if exists public.admin_agencies();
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
    (select count(*)::int from public.brands b where b.workspace_id = w.id and b.deleted_at is null),
    (select count(*)::int from public.projects pr where pr.workspace_id = w.id and pr.deleted_at is null),
    (select count(*)::int from public.previews v where v.workspace_id = w.id and v.deleted_at is null),
    (select count(distinct bp.run_id)::int from public.brand_prompts bp where bp.workspace_id = w.id and bp.created_at >= date_trunc('month', now())),
    greatest(w.updated_at, (select max(v.updated_at) from public.previews v where v.workspace_id = w.id))
  from public.workspaces w
  where private.is_platform_admin() and w.deleted_at is null
  order by w.created_at;
$$;
revoke execute on function public.admin_agencies() from public, anon;
grant execute on function public.admin_agencies() to authenticated;
