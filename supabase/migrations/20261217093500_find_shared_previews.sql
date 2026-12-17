-- Public lookup for the homepage: a customer types their website or company name
-- and gets the published previews made for them.
-- SECURITY DEFINER on purpose: customers are not signed in.
-- Exact matches only (no partial search), published previews only, at most 5 rows,
-- and only the fields needed to open the link.
create or replace function public.find_shared_previews(p_query text)
returns table (slug text, brand_name text, label text, agency_name text)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select
      lower(trim(p_query)) as raw,
      regexp_replace(regexp_replace(regexp_replace(lower(trim(p_query)), '^https?://', ''), '^www\.', ''), '[/?#:].*$', '') as host,
      regexp_replace(lower(trim(p_query)), '[^a-z0-9]+', '', 'g') as compact
  )
  select v.share_slug, b.name, v.label, w.name
  from q, public.previews v
  join public.projects p on p.id = v.project_id
  join public.brands b on b.id = p.brand_id
  join public.workspaces w on w.id = v.workspace_id
  where v.status = 'published'
    and v.share_slug is not null
    and char_length(q.raw) between 3 and 200
    and (
      v.share_slug = q.raw
      or (q.host like '%_._%' and (
        regexp_replace(regexp_replace(regexp_replace(lower(coalesce(b.website_url, '')), '^https?://', ''), '^www\.', ''), '[/?#:].*$', '') = q.host
        or regexp_replace(regexp_replace(regexp_replace(lower(v.website_url), '^https?://', ''), '^www\.', ''), '[/?#:].*$', '') = q.host
      ))
      or (char_length(q.compact) >= 4 and regexp_replace(lower(b.name), '[^a-z0-9]+', '', 'g') = q.compact)
    )
  order by v.published_at desc nulls last
  limit 5
$$;

revoke all on function public.find_shared_previews(text) from public;
grant execute on function public.find_shared_previews(text) to anon, authenticated;
