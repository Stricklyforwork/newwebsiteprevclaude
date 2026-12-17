-- Findability over secrecy (the owner's call):
-- 1. Homepage lookup opens a clear match right away. It asks for the city or
--    state only when several businesses look alike, and accepts close answers.
-- 2. Share links read as the company name: name_share_link() picks
--    company-name, then company-name-city, then company-name-2 and so on.
-- 3. Customer responses: 30 a minute per visitor, 300 a minute per preview,
--    so one busy visitor can't block everyone else.

create or replace function private.place_matches(p_input text, p_city text, p_state text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_compact text := regexp_replace(lower(coalesce(p_input, '')), '[^a-z]', '', 'g');
  v_tokens text[] := regexp_split_to_array(lower(coalesce(p_input, '')), '[^a-z]+');
  v_city text := regexp_replace(lower(coalesce(p_city, '')), '[^a-z]', '', 'g');
  v_abbr text;
  v_name text;
  v_tok text;
begin
  if char_length(v_compact) < 2 then
    return false;
  end if;
  if char_length(v_city) >= 3 then
    if position(v_city in v_compact) > 0 then
      return true;
    end if;
    -- Typos: "Napperville", "san antonia"
    if extensions.similarity(v_city, v_compact) >= 0.4 then
      return true;
    end if;
    foreach v_tok in array v_tokens loop
      if char_length(v_tok) >= 4 and extensions.similarity(v_city, v_tok) >= 0.5 then
        return true;
      end if;
    end loop;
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
  return position(v_name in v_compact) > 0 or v_abbr = any(v_tokens) or extensions.similarity(v_name, v_compact) >= 0.5;
end;
$$;

create or replace function private.lookup_matches(p_query text)
returns table (slug text, brand_name text, label text, agency_name text, city text, state text, published_at timestamptz, strong boolean)
language sql
stable
set search_path = ''
as $$
  with q as (
    select private.host_of(p_query) as host,
           private.norm_name(p_query) as name,
           replace(private.norm_name(p_query), ' ', '') as compact
  )
  select v.share_slug, b.name, v.label, w.name, b.city, b.state, v.published_at,
    (q.host like '%_._%' and (private.host_of(b.website_url) = q.host or private.host_of(v.website_url) = q.host))
      or replace(private.norm_name(b.name), ' ', '') = q.compact
      or extensions.similarity(private.norm_name(b.name), q.name) >= 0.6
  from q, public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  join public.workspaces w on w.id = v.workspace_id
  where v.status = 'published' and v.share_slug is not null
    and char_length(q.compact) >= 3
    and (
      (q.host like '%_._%' and (private.host_of(b.website_url) = q.host or private.host_of(v.website_url) = q.host))
      or regexp_replace(private.host_of(b.website_url), '\.[a-z.]+$', '') = q.compact
      or extensions.similarity(private.norm_name(b.name), q.name) >= 0.4
      or (char_length(q.compact) >= 5 and extensions.word_similarity(q.name, private.norm_name(b.name)) >= 0.45)
      or (char_length(q.compact) >= 5 and position(q.compact in replace(private.norm_name(b.name), ' ', '')) > 0)
      or (char_length(replace(private.norm_name(b.name), ' ', '')) >= 5 and position(replace(private.norm_name(b.name), ' ', '') in q.compact) > 0)
    )
  order by v.published_at desc nulls last
  limit 20
$$;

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
  v_all integer;
  v_strong integer;
begin
  if char_length(v_raw) < 3 or char_length(v_raw) > 200 then
    return jsonb_build_object('status', 'none');
  end if;

  -- The link name itself, typed or pasted
  select jsonb_agg(jsonb_build_object('slug', v.share_slug, 'brand_name', b.name, 'label', v.label, 'agency_name', w.name))
  into v_found
  from public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  join public.workspaces w on w.id = v.workspace_id
  where v.status = 'published' and v.share_slug = regexp_replace(regexp_replace(v_raw, '^https?://[^/]+/(#/p/)?', ''), '[^a-z0-9-]', '', 'g');
  if v_found is not null then
    return jsonb_build_object('status', 'found', 'previews', v_found);
  end if;

  select count(*), count(*) filter (where c.strong) into v_all, v_strong from private.lookup_matches(p_query) c;
  if v_all = 0 then
    return jsonb_build_object('status', 'none');
  end if;

  -- One clear match opens right away
  if v_all = 1 or v_strong = 1 then
    select jsonb_agg(jsonb_build_object('slug', c.slug, 'brand_name', c.brand_name, 'label', c.label, 'agency_name', c.agency_name))
    into v_found
    from (select * from private.lookup_matches(p_query) c where v_all = 1 or c.strong limit 1) c;
    return jsonb_build_object('status', 'found', 'previews', v_found);
  end if;

  -- Several look alike: ask where the business is
  if p_place is null or trim(p_place) = '' then
    return jsonb_build_object('status', 'verify');
  end if;

  v_ip := coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown');
  if (select count(*) from private.lookup_attempts where ip = v_ip and at > now() - interval '15 minutes') >= 12 then
    return jsonb_build_object('status', 'limited');
  end if;
  insert into private.lookup_attempts (ip) values (v_ip);

  -- Matches on place, plus any whose place we don't know yet
  select jsonb_agg(jsonb_build_object('slug', m.slug, 'brand_name', m.brand_name, 'label', m.label, 'agency_name', m.agency_name))
  into v_found
  from (
    select * from private.lookup_matches(p_query) c
    where private.place_matches(p_place, c.city, c.state)
       or (coalesce(c.city, '') = '' and coalesce(c.state, '') = '')
    order by private.place_matches(p_place, c.city, c.state) desc, c.published_at desc nulls last
    limit 5
  ) m;
  if v_found is null then
    return jsonb_build_object('status', 'none');
  end if;
  return jsonb_build_object('status', 'found', 'previews', v_found);
end;
$$;

-- Company-name link for a preview. Members only. Returns the link name.
create or replace function public.name_share_link(p_preview_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_ws uuid;
  v_current text;
  v_name text;
  v_city text;
  v_base text;
  v_try text;
  n integer := 2;
begin
  select v.workspace_id, v.share_slug, b.name, b.city into v_ws, v_current, v_name, v_city
  from public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  where v.id = p_preview_id;
  if v_ws is null or not private.is_workspace_member(v_ws) then
    raise exception 'Preview not found';
  end if;
  v_base := left(trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')), 50);
  v_city := trim(both '-' from regexp_replace(lower(coalesce(v_city, '')), '[^a-z0-9]+', '-', 'g'));
  if v_current is not null and (v_current = v_base or v_current like v_base || '-%') then
    return v_current;
  end if;
  if char_length(v_base) < 8 then
    v_base := v_base || '-' || case when v_city <> '' then v_city else 'preview' end;
  end if;
  v_try := v_base;
  if exists (select 1 from public.previews where share_slug = v_try and id <> p_preview_id) and v_city <> '' and position(v_city in v_base) = 0 then
    v_try := v_base || '-' || v_city;
  end if;
  while exists (select 1 from public.previews where share_slug = v_try and id <> p_preview_id) loop
    v_try := v_base || '-' || n;
    n := n + 1;
  end loop;
  update public.previews set share_slug = v_try where id = p_preview_id;
  return v_try;
end;
$$;
revoke all on function public.name_share_link(uuid) from public;
grant execute on function public.name_share_link(uuid) to authenticated;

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
begin
  select v.id, v.workspace_id into v_preview, v_ws from public.previews v
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    raise exception 'Preview not found';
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
  insert into public.preview_responses (workspace_id, preview_id, kind, component_id, component_name, visitor_id, visitor_name, visitor_email, data)
  values (v_ws, v_preview, p_kind, left(p_component_id, 100), left(p_component_name, 200), left(p_visitor_id, 100), left(p_visitor_name, 200), left(p_visitor_email, 320), coalesce(p_data, '{}'::jsonb));
end;
$$;
