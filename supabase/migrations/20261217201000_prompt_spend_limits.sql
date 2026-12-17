-- Guardrails on prompt spending: a monthly limit per agency and a daily cap for the whole platform.
alter table public.workspaces add column if not exists prompt_limit_month integer not null default 100 check (prompt_limit_month between 0 and 100000);

create or replace function private.guard_agency_billing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.is_platform_admin() or (select auth.uid()) is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.billing_status := 'pending';
    new.plan := 'standard';
    new.pitch_limit := null;
    new.prompt_limit_month := 100;
  else
    new.billing_status := old.billing_status;
    new.plan := old.plan;
    new.pitch_limit := old.pitch_limit;
    new.prompt_limit_month := old.prompt_limit_month;
  end if;
  return new;
end $$;

create table if not exists public.platform_limits (
  id boolean primary key default true check (id),
  prompt_runs_per_day integer not null default 200 check (prompt_runs_per_day between 0 and 100000),
  updated_at timestamptz not null default now()
);
alter table public.platform_limits enable row level security;
create policy "Platform admins read limits" on public.platform_limits for select to authenticated using (private.is_platform_admin());
create policy "Platform admins change limits" on public.platform_limits for update to authenticated using (private.is_platform_admin()) with check (private.is_platform_admin());
insert into public.platform_limits (id) values (true) on conflict (id) do nothing;
