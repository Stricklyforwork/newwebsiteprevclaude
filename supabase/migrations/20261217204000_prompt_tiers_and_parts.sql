-- Prompt tiers (Standard, Advanced, Premium). Longer tiers are written in parts, in parallel,
-- so each part fits inside one edge function run. Parts are joined into the final prompt.
alter table public.prompt_runs
  add column if not exists tier text not null default 'standard' check (tier in ('standard', 'advanced', 'premium')),
  add column if not exists units integer not null default 1,
  add column if not exists parts_expected integer not null default 3,
  add column if not exists parts_done integer not null default 0;

create table if not exists public.prompt_run_parts (
  run_id uuid not null references public.prompt_runs(id) on delete cascade,
  variant text not null check (variant in ('A', 'B', 'C')),
  part integer not null,
  body text not null,
  created_at timestamptz not null default now(),
  primary key (run_id, variant, part)
);
alter table public.prompt_run_parts enable row level security;
-- No policies: only the prompt writer (service role) reads and writes parts.

create or replace function public.save_prompt_part(p_run uuid, p_variant text, p_part integer, p_body text, p_in integer, p_out integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_done integer;
begin
  perform 1 from public.prompt_runs where id = p_run for update;
  insert into public.prompt_run_parts (run_id, variant, part, body) values (p_run, p_variant, p_part, p_body)
  on conflict (run_id, variant, part) do nothing;
  update public.prompt_runs
     set parts_done = (select count(*) from public.prompt_run_parts where run_id = p_run),
         input_tokens = coalesce(input_tokens, 0) + coalesce(p_in, 0),
         output_tokens = coalesce(output_tokens, 0) + coalesce(p_out, 0)
   where id = p_run
   returning parts_done into v_done;
  return v_done;
end;
$$;
revoke execute on function public.save_prompt_part(uuid, text, integer, text, integer, integer) from public, anon, authenticated;
grant execute on function public.save_prompt_part(uuid, text, integer, text, integer, integer) to service_role;

create or replace function public.add_run_tokens(p_run uuid, p_in integer, p_out integer)
returns void language sql security definer set search_path = '' as $$
  update public.prompt_runs set input_tokens = coalesce(input_tokens, 0) + coalesce(p_in, 0), output_tokens = coalesce(output_tokens, 0) + coalesce(p_out, 0) where id = p_run;
$$;
revoke execute on function public.add_run_tokens(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.add_run_tokens(uuid, integer, integer) to service_role;

-- The plan for each run holds the foundation prompt, so agencies never read it.
create table if not exists public.prompt_run_plans (
  run_id uuid primary key references public.prompt_runs(id) on delete cascade,
  plan text not null,
  created_at timestamptz not null default now()
);
alter table public.prompt_run_plans enable row level security;
-- No policies: service role only.
