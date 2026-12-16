-- Composite foreign key indexes
create index if not exists projects_brand_ws_idx on public.projects(brand_id, workspace_id);
create index if not exists previews_project_ws_idx on public.previews(project_id, workspace_id);
create index if not exists workspaces_owner_idx on public.workspaces(owner_id);

-- Contacts: prospects and decision-makers, optionally tied to a brand
create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid,
  full_name text not null check (char_length(full_name) between 1 and 200),
  email text,
  phone text,
  role text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index contacts_workspace_idx on public.contacts(workspace_id);
create index contacts_brand_ws_idx on public.contacts(brand_id, workspace_id);
create trigger contacts_updated before update on public.contacts for each row execute function public.set_updated_at();

alter table public.contacts enable row level security;
create policy "Members read contacts" on public.contacts for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add contacts" on public.contacts for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members edit contacts" on public.contacts for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete contacts" on public.contacts for delete to authenticated using (private.is_workspace_member(workspace_id));

-- One call creates (or reuses) the brand, a draft project and its first preview.
-- SECURITY INVOKER: row level security still applies to every insert.
create or replace function public.create_preview(
  p_workspace_id uuid,
  p_website_url text,
  p_brand_id uuid default null,
  p_brand_name text default null,
  p_project_name text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_brand uuid := p_brand_id;
  v_project uuid;
  v_preview uuid;
  v_host text;
begin
  if p_website_url is null or char_length(trim(p_website_url)) = 0 then
    raise exception 'Website URL is required';
  end if;
  v_host := regexp_replace(regexp_replace(lower(p_website_url), '^https?://(www\.)?', ''), '/.*$', '');

  if v_brand is null then
    select b.id into v_brand from public.brands b
      where b.workspace_id = p_workspace_id
        and regexp_replace(regexp_replace(lower(coalesce(b.website_url, '')), '^https?://(www\.)?', ''), '/.*$', '') = v_host
      limit 1;
  end if;

  if v_brand is null then
    insert into public.brands (workspace_id, name, website_url, created_by)
      values (p_workspace_id, coalesce(nullif(trim(p_brand_name), ''), v_host), v_host, auth.uid())
      returning id into v_brand;
  end if;

  insert into public.projects (workspace_id, brand_id, name, created_by)
    values (p_workspace_id, v_brand, coalesce(nullif(trim(p_project_name), ''), 'Website redesign'), auth.uid())
    returning id into v_project;

  insert into public.previews (workspace_id, project_id, website_url, created_by, share_slug)
    values (p_workspace_id, v_project, trim(p_website_url), auth.uid(), substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
    returning id into v_preview;

  return v_preview;
end $$;
revoke execute on function public.create_preview(uuid, text, uuid, text, text) from public, anon;
grant execute on function public.create_preview(uuid, text, uuid, text, text) to authenticated;
