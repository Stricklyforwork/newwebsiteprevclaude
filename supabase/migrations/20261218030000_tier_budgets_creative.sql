-- Creative prompts run longer: give each tier room so the writer never needs a costly rewrite.
update public.platform_limits set tier_budgets = '{"standard": 15000, "advanced": 28000, "premium": 49000}'::jsonb;
