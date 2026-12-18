-- New prompt sizes and prices: Standard 20k / 3 credits, Advanced 35k / 5 credits, Premium 50k / 7 credits.
update platform_limits set tier_credits = '{"standard":3,"advanced":5,"premium":7}'::jsonb, tier_budgets = '{"standard":22000,"advanced":38000,"premium":49500}'::jsonb, continuation_credits = 2;

insert into prompt_guide_versions (guide_id, version, body, state)
select guide_id, 'v2.5', replace(body, 'Standard: about 12,000 characters. Cover sections 1 to 13 with every real section, then 14 to 18 briefly. Advanced: about 22,000 characters, everything in full. Premium: up to about 45,000, everything in full plus per-page copy, more variations and detailed states.', 'Standard: about 20,000 characters, never under 18,000. Everything in full for the home page, other real pages planned with purpose and action. Advanced: about 35,000 characters, everything in full plus photo assignments, image briefs and the main inner pages with layout and key copy. Premium: about 46,000 characters, never over 49,000, everything in full plus a page for every real service, category and location, per-page SEO, more variations and detailed states.'), 'draft'
from prompt_guide_versions v join prompt_guides g on g.id = v.guide_id
where g.slug = 'engine-generator' and v.state = 'active'
  and not exists (select 1 from prompt_guide_versions x where x.guide_id = g.id and x.version = 'v2.5');

update prompt_guide_versions v set state = 'retired' from prompt_guides g
where g.id = v.guide_id and g.slug = 'engine-generator' and v.state = 'active' and v.version <> 'v2.5';

update prompt_guide_versions v set state = 'active' from prompt_guides g
where g.id = v.guide_id and g.slug = 'engine-generator' and v.version = 'v2.5';
