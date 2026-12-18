-- Server-kept offer clocks for shared preview links.
-- One row per preview and offer (a countdown component, or 'deal' for the price hold).
-- The clock starts on the first customer visit, so every device sees the same deadline.
-- The comeback bonus is shown once, and a price lock holds for a set number of days.

create table public.preview_offer_clocks (
  preview_id uuid not null,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  offer_key text not null check (char_length(offer_key) between 1 and 100),
  started_at timestamptz not null default now(),
  bonus_at timestamptz,
  locked_at timestamptz,
  lock_until timestamptz,
  locked_by text check (char_length(locked_by) <= 320),
  snapshot jsonb not null default '{}'::jsonb check (pg_column_size(snapshot) <= 8000),
  updated_at timestamptz not null default now(),
  primary key (preview_id, offer_key),
  foreign key (preview_id, workspace_id) references public.previews(id, workspace_id) on delete cascade
);
create index preview_offer_clocks_ws_idx on public.preview_offer_clocks(workspace_id);

alter table public.preview_offer_clocks enable row level security;
create policy "Members read offer clocks" on public.preview_offer_clocks for select to authenticated using (private.is_workspace_member(workspace_id));
-- Members can reset a clock or end a hold (delete). Customers only go through the functions below.
create policy "Members delete offer clocks" on public.preview_offer_clocks for delete to authenticated using (private.is_workspace_member(workspace_id));

/*
 * Read (and start) the clock for one offer on a shared link.
 * The agency's own visits never start it. Returns the server time so the browser can correct its clock.
 */
create or replace function public.offer_clock(p_slug text, p_offer_key text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_preview uuid;
  v_ws uuid;
  v_team boolean;
  r public.preview_offer_clocks%rowtype;
begin
  if p_slug is null or char_length(p_slug) < 8 or p_offer_key is null or char_length(p_offer_key) not between 1 and 100 then
    raise exception 'Bad request';
  end if;
  select v.id, v.workspace_id into v_preview, v_ws from public.previews v
    where v.share_slug = p_slug and v.status = 'published';
  if v_preview is null then
    raise exception 'Preview not found';
  end if;
  v_team := (select auth.uid()) is not null and private.is_workspace_member(v_ws);

  select * into r from public.preview_offer_clocks c where c.preview_id = v_preview and c.offer_key = p_offer_key;
  if not found and not v_team then
    if (select count(*) from public.preview_offer_clocks c where c.preview_id = v_preview) >= 50 then
      raise exception 'Too many offers';
    end if;
    insert into public.preview_offer_clocks (preview_id, workspace_id, offer_key)
    values (v_preview, v_ws, p_offer_key)
    on conflict (preview_id, offer_key) do nothing;
    select * into r from public.preview_offer_clocks c where c.preview_id = v_preview and c.offer_key = p_offer_key;
  end if;

  return jsonb_build_object(
    'now', now(),
    'team', v_team,
    'started_at', r.started_at,
    'bonus_at', r.bonus_at,
    'locked_at', r.locked_at,
    'lock_until', r.lock_until,
    'snapshot', coalesce(r.snapshot, '{}'::jsonb)
  );
end;
$function$;

/*
 * Mark the comeback bonus as shown ('bonus'), or hold the customer's price ('lock').
 * Times come from the server. A lock holds for p_days (1 to 30) and is not extended while it is still active.
 */
create or replace function public.offer_mark(p_slug text, p_offer_key text, p_what text, p_days integer default 7, p_snapshot jsonb default '{}'::jsonb, p_email text default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_preview uuid;
  v_ws uuid;
begin
  if p_what not in ('bonus', 'lock') then
    raise exception 'Bad request';
  end if;
  select v.id, v.workspace_id into v_preview, v_ws from public.previews v
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    raise exception 'Preview not found';
  end if;
  -- The agency testing its own link does not change the customer's clock.
  if (select auth.uid()) is not null and private.is_workspace_member(v_ws) then
    return public.offer_clock(p_slug, p_offer_key);
  end if;
  if pg_column_size(coalesce(p_snapshot, '{}'::jsonb)) > 8000 then
    raise exception 'Too large';
  end if;

  insert into public.preview_offer_clocks (preview_id, workspace_id, offer_key)
  values (v_preview, v_ws, p_offer_key)
  on conflict (preview_id, offer_key) do nothing;

  if p_what = 'bonus' then
    update public.preview_offer_clocks set bonus_at = coalesce(bonus_at, now()), updated_at = now()
      where preview_id = v_preview and offer_key = p_offer_key;
  else
    update public.preview_offer_clocks
      set locked_at = now(),
          lock_until = now() + make_interval(days => greatest(1, least(30, coalesce(p_days, 7)))),
          locked_by = left(p_email, 320),
          snapshot = coalesce(p_snapshot, '{}'::jsonb),
          updated_at = now()
      where preview_id = v_preview and offer_key = p_offer_key
        and (lock_until is null or lock_until < now());
  end if;
  return public.offer_clock(p_slug, p_offer_key);
end;
$function$;

revoke execute on function public.offer_clock(text, text) from public;
revoke execute on function public.offer_mark(text, text, text, integer, jsonb, text) from public;
grant execute on function public.offer_clock(text, text) to anon, authenticated;
grant execute on function public.offer_mark(text, text, text, integer, jsonb, text) to anon, authenticated;
