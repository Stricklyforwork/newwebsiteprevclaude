-- Agencies can bring their own API keys. Claude writes prompts; OpenAI makes images.
-- Keys live in Supabase Vault, encrypted at rest. The app only ever shows the last 4 characters.
-- A key can cover the whole agency or one brand. A brand key wins over the agency key.
create table if not exists public.agency_api_keys (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid,
  purpose text not null check (purpose in ('prompts', 'images')),
  provider text not null check (provider in ('anthropic', 'openai')),
  model text not null check (char_length(model) between 3 and 60),
  secret_id uuid not null,
  last4 text not null check (char_length(last4) = 4),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade,
  check ((purpose = 'prompts' and provider = 'anthropic') or (purpose = 'images' and provider = 'openai'))
);
create unique index if not exists agency_api_keys_scope_idx on public.agency_api_keys (workspace_id, coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid), purpose);
alter table public.agency_api_keys enable row level security;
drop policy if exists "Members see which keys exist" on public.agency_api_keys;
create policy "Members see which keys exist" on public.agency_api_keys for select to authenticated using (private.is_workspace_member(workspace_id));
grant select on public.agency_api_keys to authenticated;

alter table public.prompt_runs add column if not exists key_source text not null default 'platform' check (key_source in ('platform', 'agency'));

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
  if v_provider = 'openai' and p_model not in ('gpt-image-2.6', 'gpt-image-2.5', 'gpt-image-2') then raise exception 'Pick an image model from the list'; end if;
  select * into v_row from public.agency_api_keys where workspace_id = p_ws and coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_brand, '00000000-0000-0000-0000-000000000000'::uuid) and purpose = p_purpose;
  if v_key = '' then
    -- Model change only.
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

create or replace function public.remove_api_key(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_row public.agency_api_keys;
begin
  select * into v_row from public.agency_api_keys where id = p_id;
  if v_row.id is null then return; end if;
  if not public.is_workspace_admin(v_row.workspace_id) then raise exception 'Only agency owners and admins can manage API keys'; end if;
  delete from public.agency_api_keys where id = p_id;
  delete from vault.secrets where id = v_row.secret_id;
end;
$$;
revoke execute on function public.remove_api_key(uuid) from public, anon;
grant execute on function public.remove_api_key(uuid) to authenticated;

-- Server only: the key to use for a brand. Brand key first, then the agency key.
create or replace function public.api_key_for(p_ws uuid, p_brand uuid, p_purpose text)
returns table (provider text, model text, api_key text) language sql security definer set search_path = '' as $$
  select k.provider, k.model, s.decrypted_secret
  from public.agency_api_keys k join vault.decrypted_secrets s on s.id = k.secret_id
  where k.workspace_id = p_ws and k.purpose = p_purpose and (k.brand_id = p_brand or k.brand_id is null)
  order by (k.brand_id is null)
  limit 1;
$$;
revoke execute on function public.api_key_for(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.api_key_for(uuid, uuid, text) to service_role;
