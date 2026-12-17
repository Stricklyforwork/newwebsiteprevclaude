-- When several businesses look alike, "verify" now also lists their places
-- ("Austin, TX") so the visitor can tap one instead of typing.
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
  v_places jsonb;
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
  where v.status = 'published' and v.share_slug = regexp_replace(regexp_replace(v_raw, '^https?://[^/]+/(#/p/)?', ''), '[^a-z0-9-]', '', 'g');
  if v_found is not null then
    return jsonb_build_object('status', 'found', 'previews', v_found);
  end if;

  select count(*), count(*) filter (where c.strong) into v_all, v_strong from private.lookup_matches(p_query) c;
  if v_all = 0 then
    return jsonb_build_object('status', 'none');
  end if;

  if v_all = 1 or v_strong = 1 then
    select jsonb_agg(jsonb_build_object('slug', c.slug, 'brand_name', c.brand_name, 'label', c.label, 'agency_name', c.agency_name))
    into v_found
    from (select * from private.lookup_matches(p_query) c where v_all = 1 or c.strong limit 1) c;
    return jsonb_build_object('status', 'found', 'previews', v_found);
  end if;

  if p_place is null or trim(p_place) = '' then
    select jsonb_agg(x.place order by x.place) into v_places
    from (
      select distinct concat_ws(', ', nullif(trim(c.city), ''), nullif(upper(trim(c.state)), '')) as place
      from private.lookup_matches(p_query) c
      where coalesce(trim(c.city), '') <> '' or coalesce(trim(c.state), '') <> ''
    ) x;
    return jsonb_build_object('status', 'verify', 'places', coalesce(v_places, '[]'::jsonb));
  end if;

  v_ip := coalesce(split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1), 'unknown');
  if (select count(*) from private.lookup_attempts where ip = v_ip and at > now() - interval '15 minutes') >= 12 then
    return jsonb_build_object('status', 'limited');
  end if;
  insert into private.lookup_attempts (ip) values (v_ip);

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

-- A match only counts as clear (opens directly) when it is exact.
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
    -- "strong" means exact: same website, or the same name once "LLC", "the" and spacing are ignored
    (q.host like '%_._%' and (private.host_of(b.website_url) = q.host or private.host_of(v.website_url) = q.host))
      or replace(private.norm_name(b.name), ' ', '') = q.compact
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
