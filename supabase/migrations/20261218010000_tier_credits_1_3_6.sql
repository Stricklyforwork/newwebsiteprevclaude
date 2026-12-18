-- Credits per concept: Standard 1, Advanced 3, Premium 6 (chosen by Dillon, 2026-12-18).
update public.platform_limits set tier_credits = '{"standard":1,"advanced":3,"premium":6}'::jsonb;
