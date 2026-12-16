-- Live visitors on shared previews, and a task list for the agency.

-- One row per visitor per preview. The customer page refreshes last_seen every 20 seconds.
create table public.preview_presence (
  preview_id uuid not null,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  visitor_id text not null check (char_length(visitor_id) between 8 and 64),
  visitor_name text check (char_length(visitor_name) <= 120),
  screen text check (char_length(screen) <= 60),
  device text check (char_length(device) <= 20),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (preview_id, visitor_id),
  foreign key (preview_id, workspace_id) references public.previews(id, workspace_id) on delete cascade
);
create index preview_presence_ws_idx on public.preview_presence(workspace_id, last_seen desc);

alter table public.preview_presence enable row level security;
create policy "Members read presence" on public.preview_presence for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members delete presence" on public.preview_presence for delete to authenticated using (private.is_workspace_member(workspace_id));
-- No insert or update policy: customers write only through touch_preview_presence().

-- Public heartbeat from a customer on a published preview.
-- SECURITY DEFINER on purpose: customers are not signed in. It writes one small row and returns nothing.
create or replace function public.touch_preview_presence(
  p_slug text,
  p_visitor_id text,
  p_visitor_name text default null,
  p_screen text default null,
  p_device text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_preview uuid;
  v_ws uuid;
begin
  if p_slug is null or char_length(p_slug) < 8 or p_visitor_id is null or char_length(p_visitor_id) not between 8 and 64 then
    return;
  end if;
  select v.id, v.workspace_id into v_preview, v_ws
  from public.previews v
  where v.share_slug = p_slug and v.status = 'published'
  limit 1;
  if v_preview is null then
    return;
  end if;

  -- Housekeeping and a brake: drop day-old rows, and stop new visitors past 300 rows per preview.
  delete from public.preview_presence where preview_id = v_preview and last_seen < now() - interval '1 day';
  if not exists (select 1 from public.preview_presence where preview_id = v_preview and visitor_id = p_visitor_id)
     and (select count(*) from public.preview_presence where preview_id = v_preview) >= 300 then
    return;
  end if;

  insert into public.preview_presence (preview_id, workspace_id, visitor_id, visitor_name, screen, device)
  values (v_preview, v_ws, p_visitor_id, left(nullif(trim(p_visitor_name), ''), 120), left(p_screen, 60), left(p_device, 20))
  on conflict (preview_id, visitor_id) do update
    set last_seen = now(),
        visitor_name = coalesce(excluded.visitor_name, public.preview_presence.visitor_name),
        screen = excluded.screen,
        device = excluded.device;
end;
$$;

revoke all on function public.touch_preview_presence(text, text, text, text, text) from public;
grant execute on function public.touch_preview_presence(text, text, text, text, text) to anon, authenticated;

-- Tasks for the team.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  due_date date,
  done_at timestamptz,
  brand_id uuid,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index tasks_workspace_idx on public.tasks(workspace_id, created_at desc);
create index tasks_brand_ws_idx on public.tasks(brand_id, workspace_id);
create index tasks_created_by_idx on public.tasks(created_by);
create trigger tasks_updated before update on public.tasks for each row execute function public.set_updated_at();
alter table public.tasks enable row level security;
create policy "Members read tasks" on public.tasks for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add tasks" on public.tasks for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members edit tasks" on public.tasks for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete tasks" on public.tasks for delete to authenticated using (private.is_workspace_member(workspace_id));
