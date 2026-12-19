-- The viewer proxy (worker/viewer-proxy) only serves websites that belong to a preview.
-- It calls this with a hostname like "la-rosa-eternal.vibepreview.app".
create or replace function public.viewer_site_allowed(p_host text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  with h as (select lower(regexp_replace(coalesce(p_host, ''), '^www\.', '')) as host)
  select char_length((select host from h)) between 3 and 253 and exists (
    select 1
    from public.previews v
    cross join lateral (
      select v.website_url as u
      union all select v.settings->>'compareUrl'
      union all select e->>'url' from jsonb_array_elements(case when jsonb_typeof(v.settings->'variants') = 'array' then v.settings->'variants' else '[]'::jsonb end) e
    ) urls
    where v.deleted_at is null
      and urls.u is not null and urls.u <> ''
      and lower(regexp_replace(split_part(split_part(regexp_replace(urls.u, '^\s*https?://', '', 'i'), '/', 1), ':', 1), '^www\.', '')) = (select host from h)
  );
$function$;

revoke all on function public.viewer_site_allowed(text) from public;
grant execute on function public.viewer_site_allowed(text) to anon, authenticated;
