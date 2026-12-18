-- Sizes are minimums, not targets to squeeze down to. Raise the ceilings so a
-- rich Standard prompt is not sent back for an extra shortening pass.
update platform_limits set tier_budgets = '{"standard":30000,"advanced":42000,"premium":49500}'::jsonb;
