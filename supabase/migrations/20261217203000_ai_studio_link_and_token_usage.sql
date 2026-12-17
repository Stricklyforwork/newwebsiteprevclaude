-- Each brand's white-labeled AI Studio link sits in the vault next to the login.
-- Prompt runs record their token use so admins see the real cost.
alter table public.brand_logins add column if not exists studio_url text check (char_length(studio_url) <= 1000);
alter table public.prompt_runs add column if not exists input_tokens integer, add column if not exists output_tokens integer, add column if not exists model text;

create or replace function public.save_brand_login(p_brand_id uuid, p_label text, p_login_url text, p_username text, p_password text, p_studio_url text)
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
  if p_studio_url is not null and p_studio_url <> '' and p_studio_url !~* '^https://' then
    raise exception 'The AI Studio link must start with https://';
  end if;
  select secret_id into v_secret from public.brand_logins where brand_id = p_brand_id;
  if p_password is not null and p_password <> '' then
    if v_secret is null then
      v_secret := vault.create_secret(p_password, 'brand-login-' || p_brand_id::text);
    else
      perform vault.update_secret(v_secret, p_password);
    end if;
  end if;
  insert into public.brand_logins (brand_id, workspace_id, label, login_url, username, secret_id, studio_url, updated_by, updated_at)
  values (p_brand_id, v_ws, coalesce(nullif(trim(p_label), ''), 'HighLevel'), nullif(trim(p_login_url), ''), nullif(trim(p_username), ''), v_secret, nullif(trim(p_studio_url), ''), auth.uid(), now())
  on conflict (brand_id) do update set label = excluded.label, login_url = excluded.login_url, username = excluded.username,
    secret_id = excluded.secret_id, studio_url = excluded.studio_url, updated_by = excluded.updated_by, updated_at = now();
  perform private.vault_log(p_brand_id, v_ws, 'changed');
end;
$$;
revoke execute on function public.save_brand_login(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.save_brand_login(uuid, text, text, text, text, text) to authenticated;
