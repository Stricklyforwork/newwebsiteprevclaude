-- Where each brand sits on a map. Filled from Google Maps when a lead is added.
alter table public.brands add column if not exists lat double precision, add column if not exists lng double precision;
