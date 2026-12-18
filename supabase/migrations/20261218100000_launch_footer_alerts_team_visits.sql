-- Launch fixes for sending preview emails.
-- 1. Agency mailing address for the email footer (required on sales emails).
-- 2. Activity alerts: each new customer response calls the notify-activity
--    edge function, which decides whether to email the agency.
-- 3. Team visits: a signed-in member of the agency opening their own link is
--    not counted as a customer view or a live visitor, and never alerts.

alter table public.workspaces
  add column if not exists mailing_address text,
  add column if not exists activity_alerts boolean not null default true;

alter table public.workspaces
  drop constraint if exists workspaces_mailing_address_len;
alter table public.workspaces
  add constraint workspaces_mailing_address_len check (mailing_address is null or char_length(mailing_address) <= 300);

alter table public.preview_responses
  add column if not exists from_team boolean not null default false,
  add column if not exists notified_at timestamptz;

-- Rows that existed before alerts were turned on never alert.
update public.preview_responses set notified_at = created_at where notified_at is null;

create or replace function public.record_preview_response(p_slug text, p_kind text, p_component_id text default null, p_component_name text default null, p_visitor_id text default null, p_visitor_name text default null, p_visitor_email text default null, p_data jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_preview uuid;
  v_ws uuid;
  v_team boolean;
begin
  select v.id, v.workspace_id into v_preview, v_ws from public.previews v
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    raise exception 'Preview not found';
  end if;
  v_team := (select auth.uid()) is not null and private.is_workspace_member(v_ws);
  -- The agency checking its own link is not a customer view.
  if v_team and p_kind = 'view' then
    return;
  end if;
  if pg_column_size(coalesce(p_data, '{}'::jsonb)) > 20000 then
    raise exception 'Response is too large';
  end if;
  if p_visitor_id is not null and (select count(*) from public.preview_responses r
      where r.preview_id = v_preview and r.visitor_id = left(p_visitor_id, 100) and r.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Too many responses, try again shortly';
  end if;
  if (select count(*) from public.preview_responses r
      where r.preview_id = v_preview and r.created_at > now() - interval '1 minute') >= 300 then
    raise exception 'Too many responses, try again shortly';
  end if;
  insert into public.preview_responses (workspace_id, preview_id, kind, component_id, component_name, visitor_id, visitor_name, visitor_email, data, from_team, notified_at)
  values (v_ws, v_preview, p_kind, left(p_component_id, 100), left(p_component_name, 200), left(p_visitor_id, 100), left(p_visitor_name, 200), left(p_visitor_email, 320), coalesce(p_data, '{}'::jsonb), v_team,
          case when v_team then now() else null end);
end;
$function$;

create or replace function public.touch_preview_presence(p_slug text, p_visitor_id text, p_visitor_name text default null, p_screen text default null, p_device text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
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
  -- The agency's own visits are not live customers.
  if (select auth.uid()) is not null and private.is_workspace_member(v_ws) then
    return;
  end if;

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
$function$;

-- Activity alerts through pg_net. The edge function reads the row itself and
-- marks it notified, so a call carries only the row id and repeats do nothing.
create extension if not exists pg_net with schema extensions;

create or replace function private.alert_new_response()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.from_team or new.notified_at is not null then
    return new;
  end if;
  perform net.http_post(
    url := 'https://tfxwdapndnaaffjbtnpc.supabase.co/functions/v1/notify-activity',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  -- An alert must never stop a customer's response from saving.
  return new;
end;
$function$;
revoke execute on function private.alert_new_response() from public, anon, authenticated;

drop trigger if exists preview_responses_alert on public.preview_responses;
create trigger preview_responses_alert
  after insert on public.preview_responses
  for each row execute function private.alert_new_response();

-- One row per alert email sent, for throttling. Only the edge function
-- (service role) reads or writes it.
create table if not exists public.activity_alerts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  preview_id uuid not null references public.previews(id) on delete cascade,
  visitor_id text,
  kind text not null,
  sent_at timestamptz not null default now()
);
create index if not exists activity_alerts_ws_idx on public.activity_alerts (workspace_id, sent_at desc);
create index if not exists activity_alerts_visitor_idx on public.activity_alerts (preview_id, visitor_id, kind, sent_at desc);
alter table public.activity_alerts enable row level security;
revoke all on public.activity_alerts from anon, authenticated;
