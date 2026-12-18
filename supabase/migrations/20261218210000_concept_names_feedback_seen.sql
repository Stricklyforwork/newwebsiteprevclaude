-- 1. Agencies can name their prompt concepts.
--    The concept label and the delivered prompt title change together.
--    A name the agency picks wins over the name the writer gives later,
--    so renaming while a run is still writing is safe.
-- 2. Feedback has a "seen" time, so a brand shows a badge for anything nobody has looked at yet.
-- Nothing is deleted. Existing prompts and responses keep their data.

alter table public.prompt_concepts
  add column if not exists named_by_agency boolean not null default false;

create or replace function public.rename_prompt_concept(p_concept uuid default null, p_prompt uuid default null, p_title text default '')
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_title text := left(btrim(regexp_replace(coalesce(p_title, ''), '\s+', ' ', 'g')), 80);
  v_ws uuid;
  v_prompt uuid;
begin
  if char_length(v_title) < 1 then
    raise exception 'Give the concept a name';
  end if;
  if p_concept is not null then
    select c.workspace_id, c.prompt_id into v_ws, v_prompt from public.prompt_concepts c where c.id = p_concept;
    if v_ws is null or not private.is_workspace_member(v_ws) then
      raise exception 'Concept not found';
    end if;
    update public.prompt_concepts set label = v_title, named_by_agency = true where id = p_concept;
    update public.brand_prompts set title = v_title where concept_id = p_concept and kind = 'concept';
  elsif p_prompt is not null then
    -- Older prompt sets have no concept row. Rename the prompt itself.
    select p.workspace_id into v_ws from public.brand_prompts p where p.id = p_prompt;
    if v_ws is null or not private.is_workspace_member(v_ws) then
      raise exception 'Prompt not found';
    end if;
    update public.brand_prompts set title = v_title where id = p_prompt;
  else
    raise exception 'Nothing to rename';
  end if;
  return v_title;
end;
$function$;

revoke all on function public.rename_prompt_concept(uuid, uuid, text) from public, anon;
grant execute on function public.rename_prompt_concept(uuid, uuid, text) to authenticated;

-- When the writer delivers a prompt for a concept the agency already named, keep the agency's name.
create or replace function private.keep_agency_concept_name()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_label text;
begin
  if new.concept_id is not null and coalesce(new.kind, 'concept') = 'concept' then
    select c.label into v_label from public.prompt_concepts c where c.id = new.concept_id and c.named_by_agency;
    if v_label is not null and v_label <> '' then
      new.title := v_label;
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists brand_prompts_keep_agency_name on public.brand_prompts;
create trigger brand_prompts_keep_agency_name before insert on public.brand_prompts
  for each row execute function private.keep_agency_concept_name();

-- 2. Seen feedback.
alter table public.preview_responses
  add column if not exists seen_at timestamptz;

-- Anything already resolved or sent by the team counts as seen. Open items stay unseen until someone opens them.
update public.preview_responses set seen_at = coalesce(replied_at, created_at)
  where seen_at is null and (status = 'resolved' or from_team or kind = 'view');

create index if not exists preview_responses_unseen_idx on public.preview_responses(workspace_id, created_at desc) where seen_at is null;

-- Page views and the team's own clicks never need a look, so they arrive already seen.
create or replace function private.seen_on_arrival()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.seen_at is null and (new.kind = 'view' or new.from_team) then
    new.seen_at := now();
  end if;
  return new;
end;
$function$;

drop trigger if exists preview_responses_seen_on_arrival on public.preview_responses;
create trigger preview_responses_seen_on_arrival before insert on public.preview_responses
  for each row execute function private.seen_on_arrival();
