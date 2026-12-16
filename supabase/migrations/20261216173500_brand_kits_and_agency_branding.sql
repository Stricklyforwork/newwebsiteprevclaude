-- Brand kits for customers and agency branding on everything a customer opens.
-- Logos are small images stored inline (data URLs, shrunk in the browser), so no public bucket is needed.

alter table public.brands
  add column if not exists secondary_color text,
  add column if not exists contact_email text,
  add column if not exists offer text;

alter table public.brands
  add constraint brands_kit_sizes check (
    char_length(coalesce(logo_url, '')) <= 200000
    and char_length(coalesce(offer, '')) <= 500
    and char_length(coalesce(contact_email, '')) <= 320
    and char_length(coalesce(primary_color, '')) <= 20
    and char_length(coalesce(secondary_color, '')) <= 20
  );

alter table public.workspaces
  add column if not exists brand_color text,
  add column if not exists show_splash boolean not null default true;

alter table public.workspaces
  add constraint workspaces_branding_sizes check (
    char_length(coalesce(logo_url, '')) <= 200000 and char_length(coalesce(brand_color, '')) <= 20
  );

-- Public read of one published preview by its share link.
-- SECURITY DEFINER on purpose: customers are not signed in. Returns only what the page shows:
-- the preview, the customer's name, logo, colors and offer, and the agency's name, logo and color.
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
    'settings', v.settings,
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
