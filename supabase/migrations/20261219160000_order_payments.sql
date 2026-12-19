-- Payment status on customer orders from preview links.
-- The agency marks an order paid (or a future payment webhook does). Provider-independent:
-- paid_via names where the money went (stripe, paypal, highlevel, other, manual).
alter table public.preview_responses add column if not exists paid_at timestamptz;
alter table public.preview_responses add column if not exists paid_amount numeric(12,2);
alter table public.preview_responses add column if not exists paid_via text;
