-- Product and service catalog, and proposals built from it.
create table public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  description text,
  category text,
  price numeric(12,2) not null default 0 check (price >= 0),
  billing text not null default 'one_time' check (billing in ('one_time','monthly','yearly')),
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_workspace_idx on public.products(workspace_id);
create index products_created_by_idx on public.products(created_by);
create trigger products_updated before update on public.products for each row execute function public.set_updated_at();
alter table public.products enable row level security;
create policy "Members read products" on public.products for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add products" on public.products for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members edit products" on public.products for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete products" on public.products for delete to authenticated using (private.is_workspace_member(workspace_id));

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  title text not null check (char_length(title) between 1 and 200),
  items jsonb not null default '[]'::jsonb,
  discount numeric(12,2) not null default 0 check (discount >= 0),
  total numeric(12,2) not null default 0,
  notes text,
  status text not null default 'draft' check (status in ('draft','sent','viewed','negotiating','accepted','declined')),
  sent_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index proposals_workspace_idx on public.proposals(workspace_id, created_at desc);
create index proposals_brand_ws_idx on public.proposals(brand_id, workspace_id);
create index proposals_created_by_idx on public.proposals(created_by);
create trigger proposals_updated before update on public.proposals for each row execute function public.set_updated_at();
alter table public.proposals enable row level security;
create policy "Members read proposals" on public.proposals for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add proposals" on public.proposals for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members edit proposals" on public.proposals for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete proposals" on public.proposals for delete to authenticated using (private.is_workspace_member(workspace_id));
