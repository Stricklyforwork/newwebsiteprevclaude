-- Prompt engine v1: versioned foundation, a guide library (industries and styles kept apart),
-- credits with an immutable ledger, site scans with real assets, strategies, concepts and private costs.
-- Adds only. Old runs and prompts stay readable.

-- 1. Foundation versions: draft, active or retired. Only one is active.
alter table public.prompt_foundation
  add column if not exists version text not null default 'starter',
  add column if not exists state text not null default 'retired' check (state in ('draft', 'active', 'retired'));
create policy "Platform admins update foundation" on public.prompt_foundation for update to authenticated
  using (private.is_platform_admin()) with check (private.is_platform_admin());

create or replace function public.admin_activate_foundation(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not allowed'; end if;
  update public.prompt_foundation set state = 'retired' where state = 'active' and id <> p_id;
  update public.prompt_foundation set state = 'active' where id = p_id;
end $$;
revoke execute on function public.admin_activate_foundation(uuid) from public, anon;
grant execute on function public.admin_activate_foundation(uuid) to authenticated;

-- 2. Guide library. Public card data here. The guide text lives in prompt_guide_versions (admins only).
create table if not exists public.prompt_guides (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('industry', 'style', 'rules', 'engine')),
  code text not null default '',
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '' check (char_length(description) <= 400),
  tags text[] not null default '{}',
  suggested_styles text[] not null default '{}',
  preview_path text,
  preview_alt text not null default '',
  preview_is_example boolean not null default true,
  active boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger prompt_guides_updated before update on public.prompt_guides for each row execute function public.set_updated_at();
alter table public.prompt_guides enable row level security;
create policy "Signed-in users read guide cards" on public.prompt_guides for select to authenticated using (true);
create policy "Platform admins add guides" on public.prompt_guides for insert to authenticated with check (private.is_platform_admin());
create policy "Platform admins edit guides" on public.prompt_guides for update to authenticated using (private.is_platform_admin()) with check (private.is_platform_admin());

create table if not exists public.prompt_guide_versions (
  id uuid primary key default gen_random_uuid(),
  guide_id uuid not null references public.prompt_guides(id) on delete cascade,
  version text not null,
  body text not null check (char_length(body) between 1 and 30000),
  preview_brief text not null default '',
  state text not null default 'draft' check (state in ('draft', 'active', 'retired')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists prompt_guide_versions_guide_idx on public.prompt_guide_versions(guide_id, created_at desc);
alter table public.prompt_guide_versions enable row level security;
create policy "Platform admins read guide text" on public.prompt_guide_versions for select to authenticated using (private.is_platform_admin());
create policy "Platform admins add guide text" on public.prompt_guide_versions for insert to authenticated with check (private.is_platform_admin());
create policy "Platform admins edit guide text" on public.prompt_guide_versions for update to authenticated using (private.is_platform_admin()) with check (private.is_platform_admin());

create or replace function public.admin_activate_guide_version(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  if not private.is_platform_admin() then raise exception 'not allowed'; end if;
  select guide_id into g from public.prompt_guide_versions where id = p_id;
  update public.prompt_guide_versions set state = 'retired' where guide_id = g and state = 'active' and id <> p_id;
  update public.prompt_guide_versions set state = 'active' where id = p_id;
end $$;
revoke execute on function public.admin_activate_guide_version(uuid) from public, anon;
grant execute on function public.admin_activate_guide_version(uuid) to authenticated;

-- The old style guides held full text that every agency could read. Lock the text to admins.
alter policy "Signed-in users read style guides" on public.style_guides using (private.is_platform_admin());

-- Preview images for guide cards. Public read, admins upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('guide-previews', 'guide-previews', true, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "Platform admins upload guide previews" on storage.objects for insert to authenticated
  with check (bucket_id = 'guide-previews' and private.is_platform_admin());
create policy "Platform admins replace guide previews" on storage.objects for update to authenticated
  using (bucket_id = 'guide-previews' and private.is_platform_admin());

-- Real client assets found on their site, stored under <workspace>/<brand>/. Members of that agency only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand-assets', 'brand-assets', false, 3145728, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon'])
on conflict (id) do nothing;
create policy "Members read brand assets" on storage.objects for select to authenticated
  using (bucket_id = 'brand-assets' and private.is_workspace_member(((storage.foldername(name))[1])::uuid));

-- 3. Credits. Settings live on platform_limits. Agencies read the public part through credit_settings().
alter table public.platform_limits
  add column if not exists tier_credits jsonb not null default '{"standard": 1, "advanced": 2, "premium": 5}',
  add column if not exists tier_budgets jsonb not null default '{"standard": 12000, "advanced": 26000, "premium": 49000}',
  add column if not exists credits_month_default integer not null default 100 check (credits_month_default >= 0),
  add column if not exists pack_credits integer not null default 25 check (pack_credits > 0),
  add column if not exists pack_price_cents integer not null default 2000 check (pack_price_cents >= 0),
  add column if not exists continuation_credits integer not null default 1 check (continuation_credits >= 0);

create or replace function public.credit_settings()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('tier_credits', l.tier_credits, 'pack_credits', l.pack_credits, 'pack_price_cents', l.pack_price_cents, 'continuation_credits', l.continuation_credits, 'credits_month_default', l.credits_month_default)
  from public.platform_limits l limit 1;
$$;
revoke execute on function public.credit_settings() from public, anon;
grant execute on function public.credit_settings() to authenticated;

alter table public.workspaces
  add column if not exists credits_month integer not null default 100 check (credits_month between 0 and 100000),
  add column if not exists credits_unlimited boolean not null default false,
  add column if not exists unlimited_label text check (unlimited_label is null or char_length(unlimited_label) <= 60),
  add column if not exists prompt_guide_fields jsonb not null default '{}',
  add column if not exists prompt_guide_version integer not null default 1;

-- Billing and credit fields change only through admins.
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
    new.credits_month := 100;
    new.credits_unlimited := false;
    new.unlimited_label := null;
  else
    new.billing_status := old.billing_status;
    new.plan := old.plan;
    new.pitch_limit := old.pitch_limit;
    new.prompt_limit_month := old.prompt_limit_month;
    new.credits_month := old.credits_month;
    new.credits_unlimited := old.credits_unlimited;
    new.unlimited_label := old.unlimited_label;
  end if;
  return new;
end $$;

-- Agency guide history: every change to the guide keeps the old copy.
create table if not exists public.agency_guide_versions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  version integer not null,
  guide_text text not null default '',
  fields jsonb not null default '{}',
  changed_by uuid,
  created_at timestamptz not null default now()
);
alter table public.agency_guide_versions enable row level security;
create policy "Members read their guide history" on public.agency_guide_versions for select to authenticated using (private.is_workspace_member(workspace_id));

create or replace function private.keep_agency_guide()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.prompt_guide is distinct from old.prompt_guide or new.prompt_guide_fields is distinct from old.prompt_guide_fields then
    insert into public.agency_guide_versions (workspace_id, version, guide_text, fields, changed_by)
    values (old.id, old.prompt_guide_version, old.prompt_guide, old.prompt_guide_fields, (select auth.uid()));
    new.prompt_guide_version := old.prompt_guide_version + 1;
  end if;
  return new;
end $$;
revoke execute on function private.keep_agency_guide() from public, anon, authenticated;
create trigger workspaces_keep_guide before update on public.workspaces for each row execute function private.keep_agency_guide();

-- The ledger. Never updated or deleted. Monthly credits reset each month. Extra credits never expire.
create table if not exists public.credit_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  delta integer not null,
  bucket text not null check (bucket in ('monthly', 'extra', 'none')),
  period date not null default date_trunc('month', now())::date,
  kind text not null check (kind in ('reserve', 'release', 'grant', 'purchase', 'adjust', 'entitlement')),
  reason text not null default '',
  operation_id text not null,
  run_id uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  unique (workspace_id, operation_id)
);
create index if not exists credit_ledger_ws_idx on public.credit_ledger(workspace_id, created_at desc);
alter table public.credit_ledger enable row level security;
create policy "Members read their ledger" on public.credit_ledger for select to authenticated using (private.is_workspace_member(workspace_id));

create or replace function private.ledger_is_final()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Rows only go away when their whole agency is deleted.
  if tg_op = 'DELETE' and not exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
    return old;
  end if;
  raise exception 'The credit ledger cannot be changed';
end $$;
revoke execute on function private.ledger_is_final() from public, anon, authenticated;
create trigger credit_ledger_final before update or delete on public.credit_ledger for each row execute function private.ledger_is_final();

create or replace function private.credit_state(ws uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'unlimited', w.credits_unlimited,
    'label', w.unlimited_label,
    'monthly', w.credits_month,
    'monthly_left', greatest(0, w.credits_month + coalesce((select sum(delta) from public.credit_ledger l where l.workspace_id = ws and l.bucket = 'monthly' and l.period = date_trunc('month', now())::date), 0)),
    'extra', coalesce((select sum(delta) from public.credit_ledger l where l.workspace_id = ws and l.bucket = 'extra'), 0)
  ) from public.workspaces w where w.id = ws;
$$;
revoke execute on function private.credit_state(uuid) from public, anon, authenticated;

create or replace function public.my_credits(p_ws uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_workspace_member(p_ws) then raise exception 'not allowed'; end if;
  return private.credit_state(p_ws);
end $$;
revoke execute on function public.my_credits(uuid) from public, anon;
grant execute on function public.my_credits(uuid) to authenticated;

-- Reserve credits for a run. Same operation id twice returns the first result and charges nothing more.
create or replace function public.reserve_credits(p_ws uuid, p_run uuid, p_amount integer, p_op text, p_reason text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s jsonb;
  m integer;
  x integer;
  from_m integer;
  from_x integer;
begin
  if p_amount < 0 then raise exception 'bad amount'; end if;
  perform 1 from public.workspaces where id = p_ws for update;
  if exists (select 1 from public.credit_ledger where workspace_id = p_ws and (operation_id = p_op or operation_id = p_op || ':m' or operation_id = p_op || ':x')) then
    return jsonb_build_object('ok', true, 'repeat', true);
  end if;
  s := private.credit_state(p_ws);
  if (s->>'unlimited')::boolean then
    insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, run_id) values (p_ws, 0, 'none', 'reserve', p_reason || ' (unlimited, ' || p_amount || ' credits)', p_op, p_run);
    return jsonb_build_object('ok', true, 'unlimited', true);
  end if;
  m := (s->>'monthly_left')::int;
  x := (s->>'extra')::int;
  if m + x < p_amount then
    return jsonb_build_object('ok', false, 'needed', p_amount, 'available', m + x);
  end if;
  from_m := least(m, p_amount);
  from_x := p_amount - from_m;
  if from_m > 0 then
    insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, run_id) values (p_ws, -from_m, 'monthly', 'reserve', p_reason, p_op || ':m', p_run);
  end if;
  if from_x > 0 then
    insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, run_id) values (p_ws, -from_x, 'extra', 'reserve', p_reason, p_op || ':x', p_run);
  end if;
  return jsonb_build_object('ok', true, 'monthly', from_m, 'extra', from_x);
end $$;
revoke execute on function public.reserve_credits(uuid, uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.reserve_credits(uuid, uuid, integer, text, text) to service_role;

-- Give back credits for work that was not delivered. Never more than the run still holds. Same op id twice is a no-op.
create or replace function public.release_credits(p_ws uuid, p_run uuid, p_amount integer, p_op text, p_reason text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  held_x integer;
  held_m integer;
  per date;
  back_x integer;
  back_m integer;
begin
  perform 1 from public.workspaces where id = p_ws for update;
  if exists (select 1 from public.credit_ledger where workspace_id = p_ws and operation_id like p_op || '%') then return 0; end if;
  select coalesce(-sum(delta), 0) into held_x from public.credit_ledger where workspace_id = p_ws and run_id = p_run and bucket = 'extra';
  select coalesce(-sum(delta), 0), max(period) into held_m, per from public.credit_ledger where workspace_id = p_ws and run_id = p_run and bucket = 'monthly';
  back_x := least(greatest(held_x, 0), p_amount);
  back_m := least(greatest(held_m, 0), p_amount - back_x);
  if back_x > 0 then
    insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, run_id) values (p_ws, back_x, 'extra', 'release', p_reason, p_op || ':x', p_run);
  end if;
  if back_m > 0 then
    insert into public.credit_ledger (workspace_id, delta, bucket, period, kind, reason, operation_id, run_id) values (p_ws, back_m, 'monthly', per, 'release', p_reason, p_op || ':m', p_run);
  end if;
  if back_x + back_m = 0 then
    insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, run_id) values (p_ws, 0, 'none', 'release', p_reason, p_op, p_run);
  end if;
  return back_x + back_m;
end $$;
revoke execute on function public.release_credits(uuid, uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.release_credits(uuid, uuid, integer, text, text) to service_role;

-- Admin: add or remove extra credits, always with a reason.
create or replace function public.admin_adjust_credits(p_ws uuid, p_amount integer, p_kind text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then raise exception 'not allowed'; end if;
  if p_kind not in ('grant', 'purchase', 'adjust') then raise exception 'bad kind'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Add a reason'; end if;
  insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, created_by)
  values (p_ws, p_amount, 'extra', p_kind, p_reason, 'admin:' || gen_random_uuid(), (select auth.uid()));
end $$;
revoke execute on function public.admin_adjust_credits(uuid, integer, text, text) from public, anon;
grant execute on function public.admin_adjust_credits(uuid, integer, text, text) to authenticated;

-- Admin: monthly credits and unlimited access. Every change writes an audit row.
create or replace function public.admin_set_credit_plan(p_ws uuid, p_monthly integer, p_unlimited boolean, p_label text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare w record;
begin
  if not private.is_platform_admin() then raise exception 'not allowed'; end if;
  if char_length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Add a reason'; end if;
  select * into w from public.workspaces where id = p_ws for update;
  update public.workspaces set credits_month = p_monthly, credits_unlimited = p_unlimited, unlimited_label = case when p_unlimited then nullif(trim(p_label), '') else null end where id = p_ws;
  insert into public.credit_ledger (workspace_id, delta, bucket, kind, reason, operation_id, created_by)
  values (p_ws, 0, 'none', 'entitlement',
    format('Monthly %s to %s. Unlimited %s to %s%s. %s', w.credits_month, p_monthly, case when w.credits_unlimited then 'on' else 'off' end, case when p_unlimited then 'on' else 'off' end, case when p_unlimited and nullif(trim(p_label), '') is not null then ' (' || trim(p_label) || ')' else '' end, p_reason),
    'admin:' || gen_random_uuid(), (select auth.uid()));
end $$;
revoke execute on function public.admin_set_credit_plan(uuid, integer, boolean, text, text) from public, anon;
grant execute on function public.admin_set_credit_plan(uuid, integer, boolean, text, text) to authenticated;

create or replace function public.admin_credit_overview()
returns table (id uuid, name text, state jsonb)
language sql stable security definer set search_path = '' as $$
  select w.id, w.name, private.credit_state(w.id) from public.workspaces w where private.is_platform_admin() order by w.created_at;
$$;
revoke execute on function public.admin_credit_overview() from public, anon;
grant execute on function public.admin_credit_overview() to authenticated;

-- 4. Project preferences and corrected facts.
alter table public.brands add column if not exists prompt_prefs jsonb not null default '{}';

create table if not exists public.brand_facts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  field text not null check (char_length(field) between 1 and 60),
  value text not null check (char_length(value) <= 2000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index if not exists brand_facts_brand_idx on public.brand_facts(brand_id, created_at desc);
alter table public.brand_facts enable row level security;
create policy "Members read facts" on public.brand_facts for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add facts" on public.brand_facts for insert to authenticated with check (private.is_workspace_member(workspace_id) and created_by = (select auth.uid()));

-- 5. Site scans. Members see the findings. The raw page text stays private.
create table if not exists public.site_snapshots (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  url text,
  status text not null default 'scanning' check (status in ('scanning', 'ready', 'partial', 'insufficient_data', 'failed')),
  stage text not null default 'Reading website',
  content_hash text,
  pages jsonb not null default '[]',
  assets jsonb not null default '[]',
  intelligence jsonb,
  recommendation jsonb,
  error text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index if not exists site_snapshots_brand_idx on public.site_snapshots(brand_id, created_at desc);
create trigger site_snapshots_updated before update on public.site_snapshots for each row execute function public.set_updated_at();
alter table public.site_snapshots enable row level security;
create policy "Members read scans" on public.site_snapshots for select to authenticated using (private.is_workspace_member(workspace_id));

create table if not exists public.site_snapshot_sources (
  snapshot_id uuid not null references public.site_snapshots(id) on delete cascade,
  url text not null,
  fetched_at timestamptz not null default now(),
  body text not null,
  primary key (snapshot_id, url)
);
alter table public.site_snapshot_sources enable row level security;
-- No policies: the scanner (service role) only.

-- 6. Runs become batches of 1 to 3 concepts.
alter table public.prompt_runs
  add column if not exists engine text not null default 'legacy',
  add column if not exists concept_count integer not null default 3 check (concept_count between 1 and 3),
  add column if not exists credits integer not null default 0,
  add column if not exists idempotency_key text,
  add column if not exists snapshot_id uuid references public.site_snapshots(id) on delete set null,
  add column if not exists strategy_id uuid,
  add column if not exists industry_slug text,
  add column if not exists style_slug text,
  add column if not exists secondary_style_slug text,
  add column if not exists preferences jsonb not null default '{}',
  add column if not exists stage text not null default 'queued',
  add column if not exists differences jsonb,
  add column if not exists updated_at timestamptz not null default now();
create unique index if not exists prompt_runs_idem_idx on public.prompt_runs(workspace_id, idempotency_key) where idempotency_key is not null;
create trigger prompt_runs_updated before update on public.prompt_runs for each row execute function public.set_updated_at();

-- Agencies read their runs but not tokens or models. Costs live in prompt_costs (admins only).
revoke select on public.prompt_runs from authenticated, anon;
grant select (id, workspace_id, brand_id, status, error, style_guide_id, site_url, notes, created_by, created_at, finished_at, image_paths, tier, units, parts_expected, parts_done,
  engine, concept_count, credits, snapshot_id, industry_slug, style_slug, secondary_style_slug, preferences, stage, differences, updated_at) on public.prompt_runs to authenticated;

create table if not exists public.prompt_strategies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  snapshot_id uuid references public.site_snapshots(id) on delete set null,
  revision_hash text not null,
  foundation_id uuid,
  guide_versions jsonb not null default '{}',
  agency_guide_version integer,
  strategy jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists prompt_strategies_hash_idx on public.prompt_strategies(brand_id, revision_hash);
alter table public.prompt_strategies enable row level security;
-- No policies: built from private guides, so the service role only.

create table if not exists public.prompt_concepts (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.prompt_runs(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  variant text not null check (variant in ('A', 'B', 'C')),
  label text not null default '',
  short_description text not null default '',
  spec jsonb not null default '{}',
  status text not null default 'planned' check (status in ('planned', 'generating', 'validating', 'complete', 'failed')),
  error text,
  attempt integer not null default 1,
  char_count integer,
  utf16_count integer,
  completion jsonb,
  prompt_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, variant)
);
create trigger prompt_concepts_updated before update on public.prompt_concepts for each row execute function public.set_updated_at();
alter table public.prompt_concepts enable row level security;
create policy "Members read concepts" on public.prompt_concepts for select to authenticated using (private.is_workspace_member(workspace_id));

create table if not exists public.prompt_concept_reviews (
  id uuid primary key default gen_random_uuid(),
  concept_id uuid not null references public.prompt_concepts(id) on delete cascade,
  attempt integer not null default 1,
  checks jsonb not null default '{}',
  review jsonb,
  raw_output text,
  repaired boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.prompt_concept_reviews enable row level security;
create policy "Platform admins read reviews" on public.prompt_concept_reviews for select to authenticated using (private.is_platform_admin());

alter table public.brand_prompts
  add column if not exists concept_id uuid,
  add column if not exists kind text not null default 'concept' check (kind in ('concept', 'continuation')),
  add column if not exists parent_id uuid references public.brand_prompts(id) on delete set null,
  add column if not exists description text not null default '',
  add column if not exists char_count integer;

-- 7. Private cost telemetry. Shared work has no concept. Unknown prices stay null.
create table if not exists public.prompt_costs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  run_id uuid references public.prompt_runs(id) on delete cascade,
  snapshot_id uuid references public.site_snapshots(id) on delete cascade,
  variant text,
  operation text not null,
  provider text not null default 'anthropic',
  model text,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(10, 4),
  pricing_basis text,
  status text not null default 'ok',
  error text,
  started_at timestamptz,
  finished_at timestamptz not null default now()
);
create index if not exists prompt_costs_run_idx on public.prompt_costs(run_id);
create index if not exists prompt_costs_ws_idx on public.prompt_costs(workspace_id, finished_at desc);
alter table public.prompt_costs enable row level security;
create policy "Platform admins read costs" on public.prompt_costs for select to authenticated using (private.is_platform_admin());

-- Admin cost view per run: shared vs per-concept, tokens, unknowns, credits charged.
create or replace function public.admin_run_costs(p_limit integer default 50)
returns table (run_id uuid, agency text, brand text, created_at timestamptz, tier text, concept_count integer, credits integer, status text, stage text,
  shared_usd numeric, concepts_usd numeric, unknown_items integer, input_tokens bigint, output_tokens bigint, legacy_in integer, legacy_out integer)
language sql stable security definer set search_path = '' as $$
  select r.id, w.name, b.name, r.created_at, r.tier, r.concept_count, r.credits, r.status, r.stage,
    coalesce(sum(c.cost_usd) filter (where c.variant is null), 0),
    coalesce(sum(c.cost_usd) filter (where c.variant is not null), 0),
    count(c.id) filter (where c.cost_usd is null)::int,
    coalesce(sum(c.input_tokens), 0), coalesce(sum(c.output_tokens), 0),
    r.input_tokens, r.output_tokens
  from public.prompt_runs r
  join public.workspaces w on w.id = r.workspace_id
  join public.brands b on b.id = r.brand_id
  left join public.prompt_costs c on c.run_id = r.id
  where private.is_platform_admin()
  group by r.id, w.name, b.name
  order by r.created_at desc
  limit least(greatest(p_limit, 1), 200);
$$;
revoke execute on function public.admin_run_costs(integer) from public, anon;
grant execute on function public.admin_run_costs(integer) to authenticated;

-- Saves one part of one concept. Returns how many parts that concept has, counted under a lock,
-- so exactly one caller sees the last part arrive.
create or replace function public.save_concept_part(p_run uuid, p_variant text, p_part integer, p_body text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_done integer;
begin
  perform 1 from public.prompt_runs where id = p_run for update;
  insert into public.prompt_run_parts (run_id, variant, part, body) values (p_run, p_variant, p_part, p_body)
  on conflict (run_id, variant, part) do update set body = excluded.body;
  select count(*) into v_done from public.prompt_run_parts where run_id = p_run and variant = p_variant;
  update public.prompt_runs set parts_done = (select count(*) from public.prompt_run_parts where run_id = p_run) where id = p_run;
  return v_done;
end $$;
revoke execute on function public.save_concept_part(uuid, text, integer, text) from public, anon, authenticated;
grant execute on function public.save_concept_part(uuid, text, integer, text) to service_role;
