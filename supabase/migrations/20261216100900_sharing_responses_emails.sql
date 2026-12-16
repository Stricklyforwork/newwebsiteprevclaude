-- Sharing, customer responses and email log for previews.

alter table public.previews add column if not exists published_at timestamptz;
alter table public.previews add constraint previews_id_ws_key unique (id, workspace_id);

-- Everything a customer does on a shared preview: views, form entries,
-- feedback, approvals, prizes, package picks, chat messages.
create table public.preview_responses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  preview_id uuid not null,
  kind text not null check (kind in ('view','form','feedback','approval','changes','prize','package','quote','chat','screenshot','comment')),
  component_id text,
  component_name text,
  visitor_id text,
  visitor_name text,
  visitor_email text,
  data jsonb not null default '{}'::jsonb,
  status text not null default 'new' check (status in ('new','resolved')),
  created_at timestamptz not null default now(),
  foreign key (preview_id, workspace_id) references public.previews(id, workspace_id) on delete cascade
);
create index preview_responses_ws_created_idx on public.preview_responses(workspace_id, created_at desc);
create index preview_responses_preview_idx on public.preview_responses(preview_id, workspace_id, created_at desc);

alter table public.preview_responses enable row level security;
create policy "Members read responses" on public.preview_responses for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members update responses" on public.preview_responses for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete responses" on public.preview_responses for delete to authenticated using (private.is_workspace_member(workspace_id));
-- No insert policy: customers write only through record_preview_response().

-- Emails that share a preview with a customer. One row per recipient, resend bumps the count.
create table public.preview_emails (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  preview_id uuid not null,
  contact_id uuid references public.contacts(id) on delete set null,
  to_email text not null check (to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  to_name text,
  subject text not null check (char_length(subject) between 1 and 300),
  message text not null default '' check (char_length(message) <= 5000),
  status text not null default 'queued' check (status in ('queued','sent','manual','failed')),
  error text,
  send_count integer not null default 0,
  last_sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (preview_id, workspace_id) references public.previews(id, workspace_id) on delete cascade
);
create index preview_emails_ws_idx on public.preview_emails(workspace_id, created_at desc);
create index preview_emails_preview_idx on public.preview_emails(preview_id, workspace_id);
create index preview_emails_contact_idx on public.preview_emails(contact_id);
create index preview_emails_created_by_idx on public.preview_emails(created_by);

alter table public.preview_emails enable row level security;
create policy "Members read emails" on public.preview_emails for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add emails" on public.preview_emails for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members update emails" on public.preview_emails for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete emails" on public.preview_emails for delete to authenticated using (private.is_workspace_member(workspace_id));

-- Public read of one published preview by its share link.
-- SECURITY DEFINER on purpose: customers are not signed in. Returns only what the page needs.
create or replace function public.get_shared_preview(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'website_url', v.website_url,
    'page_title', v.page_title,
    'favicon_url', v.favicon_url,
    'settings', v.settings,
    'brand_name', b.name
  )
  from public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8
  limit 1
$$;

-- Public write of one customer response on a published preview.
create or replace function public.record_preview_response(
  p_slug text,
  p_kind text,
  p_component_id text default null,
  p_component_name text default null,
  p_visitor_id text default null,
  p_visitor_name text default null,
  p_visitor_email text default null,
  p_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_preview uuid;
  v_ws uuid;
  v_recent integer;
begin
  select v.id, v.workspace_id into v_preview, v_ws from public.previews v
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    raise exception 'Preview not found';
  end if;
  if pg_column_size(coalesce(p_data, '{}'::jsonb)) > 20000 then
    raise exception 'Response is too large';
  end if;
  select count(*) into v_recent from public.preview_responses r
    where r.preview_id = v_preview and r.created_at > now() - interval '1 minute';
  if v_recent >= 120 then
    raise exception 'Too many responses, try again shortly';
  end if;
  insert into public.preview_responses (workspace_id, preview_id, kind, component_id, component_name, visitor_id, visitor_name, visitor_email, data)
  values (v_ws, v_preview, p_kind, left(p_component_id, 100), left(p_component_name, 200), left(p_visitor_id, 100), left(p_visitor_name, 200), left(p_visitor_email, 320), coalesce(p_data, '{}'::jsonb));
end;
$$;

revoke all on function public.get_shared_preview(text) from public;
revoke all on function public.record_preview_response(text, text, text, text, text, text, text, jsonb) from public;
grant execute on function public.get_shared_preview(text) to anon, authenticated;
grant execute on function public.record_preview_response(text, text, text, text, text, text, text, jsonb) to anon, authenticated;
