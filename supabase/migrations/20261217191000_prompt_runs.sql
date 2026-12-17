-- One row per prompt-writing run, so the app can show progress and errors.
create table if not exists public.prompt_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  error text,
  style_guide_id uuid references public.style_guides(id) on delete set null,
  site_url text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index if not exists prompt_runs_brand_idx on public.prompt_runs(brand_id, created_at desc);
alter table public.prompt_runs enable row level security;
create policy "Members read prompt runs" on public.prompt_runs for select to authenticated using (private.is_workspace_member(workspace_id));
-- Written only by the write-prompts function (service role) after it checks the caller.
