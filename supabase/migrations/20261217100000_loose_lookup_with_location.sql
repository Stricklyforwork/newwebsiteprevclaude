-- Security fixes from the QA report, plus homepage lookup v2.
-- 1. Homepage lookup: a business name or website alone never opens a preview.
--    The visitor must also give the city or state the agency saved on the brand.
--    Names match loosely (typos, LLC, "the"). Unknown locations are denied.
--    Location guesses are limited per network address.
-- 2. Preview emails: only approved workspaces may send through our email service.
-- 3. Customer links no longer download the team's internal Studio comments.

create extension if not exists pg_trgm with schema extensions;

alter table public.brands
  add column if not exists city text check (char_length(city) <= 120),
  add column if not exists state text check (char_length(state) <= 60);

create table if not exists private.us_states (abbr text primary key, name text not null);
insert into private.us_states (abbr, name) values
  ('AL','Alabama'),('AK','Alaska'),('AZ','Arizona'),('AR','Arkansas'),('CA','California'),('CO','Colorado'),('CT','Connecticut'),
  ('DE','Delaware'),('DC','District of Columbia'),('FL','Florida'),('GA','Georgia'),('HI','Hawaii'),('ID','Idaho'),('IL','Illinois'),
  ('IN','Indiana'),('IA','Iowa'),('KS','Kansas'),('KY','Kentucky'),('LA','Louisiana'),('ME','Maine'),('MD','Maryland'),
  ('MA','Massachusetts'),('MI','Michigan'),('MN','Minnesota'),('MS','Mississippi'),('MO','Missouri'),('MT','Montana'),
  ('NE','Nebraska'),('NV','Nevada'),('NH','New Hampshire'),('NJ','New Jersey'),('NM','New Mexico'),('NY','New York'),
  ('NC','North Carolina'),('ND','North Dakota'),('OH','Ohio'),('OK','Oklahoma'),('OR','Oregon'),('PA','Pennsylvania'),
  ('RI','Rhode Island'),('SC','South Carolina'),('SD','South Dakota'),('TN','Tennessee'),('TX','Texas'),('UT','Utah'),
  ('VT','Vermont'),('VA','Virginia'),('WA','Washington'),('WV','West Virginia'),('WI','Wisconsin'),('WY','Wyoming')
on conflict (abbr) do nothing;

-- "The Smith & Sons Plumbing, LLC" -> "smith sons plumbing"
create or replace function private.norm_name(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(regexp_replace(
    regexp_replace(
      regexp_replace(lower(coalesce(p, '')), '&|\+', ' and ', 'g'),
      '[^a-z0-9]+', ' ', 'g'),
    '(^| )(the|and|llc|l l c|inc|incorporated|co|corp|corporation|company|ltd|limited|pllc|llp|lp|group)(?= |$)', ' ', 'g'))
$$;

create or replace function private.host_of(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(regexp_replace(regexp_replace(lower(trim(coalesce(p, ''))), '^https?://', ''), '^www\.', ''), '[/?#:].*$', '')
$$;

-- Does what the visitor typed ("Austin", "TX", "Austin, Texas") fit the brand's city or state?
create or replace function private.place_matches(p_input text, p_city text, p_state text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_in text := lower(coalesce(p_input, ''));
  v_compact text := regexp_replace(lower(coalesce(p_input, '')), '[^a-z]', '', 'g');
  v_tokens text[] := regexp_split_to_array(lower(coalesce(p_input, '')), '[^a-z]+');
  v_city text := regexp_replace(lower(coalesce(p_city, '')), '[^a-z]', '', 'g');
  v_abbr text;
  v_name text;
begin
  if char_length(v_compact) < 2 then
    return false;
  end if;
  if char_length(v_city) >= 3 and position(v_city in v_compact) > 0 then
    return true;
  end if;
  if p_state is null or trim(p_state) = '' then
    return false;
  end if;
  select lower(s.abbr), regexp_replace(lower(s.name), '[^a-z]', '', 'g') into v_abbr, v_name
  from private.us_states s
  where lower(s.abbr) = lower(trim(p_state)) or regexp_replace(lower(s.name), '[^a-z]', '', 'g') = regexp_replace(lower(p_state), '[^a-z]', '', 'g')
  limit 1;
  if v_abbr is null then
    v_name := regexp_replace(lower(p_state), '[^a-z]', '', 'g');
    return char_length(v_name) >= 3 and position(v_name in v_compact) > 0;
  end if;
  return position(v_name in v_compact) > 0 or v_abbr = any(v_tokens);
end;
$$;

-- Published previews whose business name or website is close to what the visitor typed.
create or replace function private.lookup_candidates(p_query text)
returns table (slug text, brand_name text, label text, agency_name text, city text, state text, published_at timestamptz)
language sql
stable
set search_path = ''
as $$
  with q as (
    select private.host_of(p_query) as host,
           private.norm_name(p_query) as name,
           replace(private.norm_name(p_query), ' ', '') as compact
  )
  select v.share_slug, b.name, v.label, w.name, b.city, b.state, v.published_at
  from q, public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  join public.workspaces w on w.id = v.workspace_id
  where v.status = 'published' and v.share_slug is not null
    and char_length(q.compact) >= 4
    and (
      (q.host like '%_._%' and (private.host_of(b.website_url) = q.host or private.host_of(v.website_url) = q.host))
      or regexp_replace(private.host_of(b.website_url), '\.[a-z.]+$', '') = q.compact
      or extensions.similarity(private.norm_name(b.name), q.name) >= 0.45
      or (char_length(q.compact) >= 6 and position(q.compact in replace(private.norm_name(b.name), ' ', '')) > 0)
      or (char_length(replace(private.norm_name(b.name), ' ', '')) >= 6 and position(replace(private.norm_name(b.name), ' ', '') in q.compact) > 0)
    )
  order by v.published_at desc nulls last
  limit 20
$$;

-- Location guesses per network address, so nobody can try all 50 states.
create table if not exists private.lookup_attempts (
  ip text not null,
  at timestamptz not null default now()
);
create index if not exists lookup_attempts_ip_idx on private.lookup_attempts (ip, at desc);

drop function if exists public.find_shared_previews(text);
drop function if exists public.find_shared_previews(text, text);

-- Public lookup for the homepage. SECURITY DEFINER on purpose: customers are not signed in.
--   exact link name             -> the preview (they were given that code)
--   name or website, no place   -> "verify", names nothing
--   name or website plus place  -> previews whose brand city or state matches, else "none"
-- At most 6 place checks per address in 15 minutes. Published previews only, at most 5.
create or replace function public.find_shared_previews(p_query text, p_place text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_raw text := lower(trim(coalesce(p_query, '')));
  v_ip text;
  v_found jsonb;
begin
  if char_length(v_raw) < 3 or char_length(v_raw) > 200 then
    return jsonb_build_object('status', 'none');
  end if;

  select jsonb_agg(jsonb_build_object('slug', v.share_slug, 'brand_name', b.name, 'label', v.label, 'agency_name', w.name))
  into v_found
  from public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  join public.workspaces w on w.id = v.workspace_id
  where v.status = 'published' and v.share_slug = v_raw;
  if v_found is not null then
    return jsonb_build_object('status', 'found', 'previews', v_found);
  end if;

  if not exists (select 1 from private.lookup_candidates(p_query)) then
    return jsonb_build_object('status', 'none');
  end if;
  if p_place is null or trim(p_place) = '' then
    return jsonb_build_object('status', 'verify');
  end if;

  v_ip := coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown');
  delete from private.lookup_attempts where at < now() - interval '1 day';
  if (select count(*) from private.lookup_attempts where ip = v_ip and at > now() - interval '15 minutes') >= 6 then
    return jsonb_build_object('status', 'limited');
  end if;
  insert into private.lookup_attempts (ip) values (v_ip);

  select jsonb_agg(jsonb_build_object('slug', m.slug, 'brand_name', m.brand_name, 'label', m.label, 'agency_name', m.agency_name))
  into v_found
  from (
    select * from private.lookup_candidates(p_query) c
    where private.place_matches(p_place, c.city, c.state)
    order by c.published_at desc nulls last
    limit 5
  ) m;
  if v_found is null then
    return jsonb_build_object('status', 'none');
  end if;
  return jsonb_build_object('status', 'found', 'previews', v_found);
end;
$$;

revoke all on function public.find_shared_previews(text, text) from public;
grant execute on function public.find_shared_previews(text, text) to anon, authenticated;

-- 2. Workspaces approved to send email through our service. Not editable from the app.
create table if not exists private.email_senders (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  approved_at timestamptz not null default now()
);
insert into private.email_senders (workspace_id) select id from public.workspaces on conflict do nothing;

create or replace function public.can_send_email(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_workspace_member(p_workspace_id)
     and exists (select 1 from private.email_senders s where s.workspace_id = p_workspace_id)
$$;
revoke all on function public.can_send_email(uuid) from public;
grant execute on function public.can_send_email(uuid) to authenticated;

-- 3. Same as before, minus the team's internal Studio comments.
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
    'settings', v.settings - 'comments',
    'brand_name', b.name,
    'brand_logo', b.logo_url,
    'brand_color', b.primary_color,
    'brand_offer', b.offer,
    'agency_name', w.name,
    'agency_logo', w.logo_url,
    'agency_color', w.brand_color,
    'agency_splash', w.show_splash
  )
  from public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  join public.workspaces w on w.id = v.workspace_id
  where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8
  limit 1
$$;
