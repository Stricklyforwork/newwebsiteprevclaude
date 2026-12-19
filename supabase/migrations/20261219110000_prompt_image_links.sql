-- Images inside prompts.
-- 1. Agencies make new images with their own OpenAI key, from their uploads, reference images or words alone.
--    Made images join the business's library (brand_uploads, source = 'generated') and delete themselves after 30 days.
-- 2. Every image a prompt names gets a temporary public link that an outside website builder (Lovable,
--    HighLevel AI Studio) can open. Links live in the public "prompt-links" bucket under random names and
--    are deleted 7 days after the agency last copied or opened the prompt. Copying again brings them back.

-- ---------- Made images in the library ----------
alter table public.brand_uploads add column if not exists source text not null default 'upload' check (source in ('upload', 'generated'));
alter table public.brand_uploads add column if not exists expires_at timestamptz;
alter table public.brand_uploads add column if not exists made_with text check (char_length(made_with) <= 2000);
create index if not exists brand_uploads_expiry_idx on public.brand_uploads (expires_at) where expires_at is not null;

-- One row per "make an image" request. Written by the prompt-images edge function only.
create table if not exists public.image_jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  status text not null default 'working' check (status in ('working', 'done', 'failed')),
  prompt text not null check (char_length(prompt) between 3 and 2000),
  source_paths text[] not null default '{}',
  shape text not null default 'landscape' check (shape in ('square', 'landscape', 'portrait')),
  role text not null default 'photo',
  model text,
  upload_id uuid references public.brand_uploads(id) on delete set null,
  error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index if not exists image_jobs_ws_idx on public.image_jobs (workspace_id, created_at desc);
alter table public.image_jobs enable row level security;
drop policy if exists "Members see image jobs" on public.image_jobs;
create policy "Members see image jobs" on public.image_jobs for select to authenticated using (private.is_workspace_member(workspace_id));
grant select on public.image_jobs to authenticated;

-- ---------- Temporary public links ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prompt-links', 'prompt-links', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- No storage policies on purpose: anyone can open a file by its random name, nobody can list, only the server writes.

create table if not exists public.prompt_image_links (
  name text primary key check (name ~ '^[a-z0-9]{24}\.(jpg|png|webp|gif)$'),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  source_bucket text not null check (source_bucket in ('prompt-images', 'brand-assets')),
  source_path text not null,
  expires_at timestamptz not null,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade,
  unique (source_bucket, source_path)
);
create index if not exists prompt_image_links_expiry_idx on public.prompt_image_links (expires_at) where removed_at is null;
alter table public.prompt_image_links enable row level security;
drop policy if exists "Members see image links" on public.prompt_image_links;
create policy "Members see image links" on public.prompt_image_links for select to authenticated using (private.is_workspace_member(workspace_id));
grant select on public.prompt_image_links to authenticated;

-- ---------- Real OpenAI image model names ----------
-- The API names are gpt-image-2.6-sunburst (fine detail) and gpt-image-2.6-flare (fast). gpt-image-2 shuts down Feb 10, 2027.
update public.agency_api_keys set model = case model
  when 'gpt-image-2.6' then 'gpt-image-2.6-sunburst'
  when 'gpt-image-2.5' then 'gpt-image-2.5-sunburst'
  when 'gpt-image-2' then 'gpt-image-2.6-sunburst'
  else model end
where purpose = 'images';

create or replace function public.save_api_key(p_ws uuid, p_brand uuid, p_purpose text, p_model text, p_key text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_provider text := case p_purpose when 'prompts' then 'anthropic' when 'images' then 'openai' end;
  v_row public.agency_api_keys;
  v_secret uuid;
  v_key text := trim(coalesce(p_key, ''));
begin
  if not public.is_workspace_admin(p_ws) then raise exception 'Only agency owners and admins can manage API keys'; end if;
  if v_provider is null then raise exception 'Unknown key type'; end if;
  if p_brand is not null and not exists (select 1 from public.brands where id = p_brand and workspace_id = p_ws) then raise exception 'That brand is not in your agency'; end if;
  if v_provider = 'anthropic' and p_model not in ('claude-opus-5-5', 'claude-sonnet-5-5') then raise exception 'Pick a Claude model from the list'; end if;
  if v_provider = 'openai' and p_model not in ('gpt-image-2.6-sunburst', 'gpt-image-2.6-flare', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare') then raise exception 'Pick an image model from the list'; end if;
  select * into v_row from public.agency_api_keys where workspace_id = p_ws and coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_brand, '00000000-0000-0000-0000-000000000000'::uuid) and purpose = p_purpose;
  if v_key = '' then
    if v_row.id is null then raise exception 'Paste the API key'; end if;
    update public.agency_api_keys set model = p_model, updated_at = now() where id = v_row.id;
    return v_row.id;
  end if;
  if char_length(v_key) > 300 or v_key ~ '\s' then raise exception 'That does not look like an API key'; end if;
  if v_provider = 'anthropic' and v_key !~ '^sk-ant-' then raise exception 'Claude keys start with sk-ant-'; end if;
  if v_provider = 'openai' and v_key !~ '^sk-' then raise exception 'OpenAI keys start with sk-'; end if;
  if v_row.id is null then
    v_secret := vault.create_secret(v_key, 'api-key-' || p_ws::text || '-' || coalesce(p_brand::text, 'all') || '-' || p_purpose);
    insert into public.agency_api_keys (workspace_id, brand_id, purpose, provider, model, secret_id, last4)
    values (p_ws, p_brand, p_purpose, v_provider, p_model, v_secret, right(v_key, 4)) returning id into v_row.id;
  else
    perform vault.update_secret(v_row.secret_id, v_key);
    update public.agency_api_keys set model = p_model, last4 = right(v_key, 4), updated_at = now() where id = v_row.id;
  end if;
  return v_row.id;
end;
$$;
revoke execute on function public.save_api_key(uuid, uuid, text, text, text) from public, anon;
grant execute on function public.save_api_key(uuid, uuid, text, text, text) to authenticated;

-- ---------- Hourly cleanup ----------
-- The edge function also cleans up whenever it runs, so links still expire if pg_cron is not available.
do $outer$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'prompt-images-cleanup';
  perform cron.schedule('prompt-images-cleanup', '17 * * * *', $job$
    select net.http_post(
      url := 'https://tfxwdapndnaaffjbtnpc.supabase.co/functions/v1/prompt-images',
      body := '{"kind":"cleanup"}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb,
      timeout_milliseconds := 30000
    );
  $job$);
exception when others then
  raise notice 'pg_cron not available, cleanup runs on use only: %', sqlerrm;
end;
$outer$;
