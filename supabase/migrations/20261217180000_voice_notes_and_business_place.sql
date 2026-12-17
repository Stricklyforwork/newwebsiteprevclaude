-- Phase 0 of the customer view fixes.
-- 1. The customer top bar shows the business city and state.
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
    'brand_city', b.city,
    'brand_state', b.state,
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
revoke all on function public.get_shared_preview(text) from public;
grant execute on function public.get_shared_preview(text) to anon, authenticated;

-- 2. Voice comments: the feedback bucket also takes short audio clips (up to 4 MB).
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','audio/webm','audio/ogg','audio/mp4'],
    file_size_limit = 4194304
where id = 'feedback-uploads';
