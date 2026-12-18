-- What an agency liked about a prompt, saved as a short note that joins its agency guide.
create table if not exists public.agency_prompt_examples (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  prompt_id uuid references public.brand_prompts(id) on delete set null,
  note text not null check (char_length(note) between 3 and 600),
  scope text not null default 'any' check (scope in ('any', 'industry', 'style')),
  industry_slug text,
  style_slug text,
  title text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists agency_prompt_examples_ws_idx on public.agency_prompt_examples(workspace_id, created_at desc);
alter table public.agency_prompt_examples enable row level security;
create policy "Members read examples" on public.agency_prompt_examples for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add examples" on public.agency_prompt_examples for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members remove examples" on public.agency_prompt_examples for delete to authenticated using (private.is_workspace_member(workspace_id));

-- Notes and the published link for each prompt while the agency builds it in AI Studio.
create table if not exists public.prompt_build_notes (
  prompt_id uuid primary key references public.brand_prompts(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  notes text not null default '' check (char_length(notes) <= 4000),
  published_url text check (published_url is null or published_url ~* '^https?://'),
  updated_at timestamptz not null default now()
);
alter table public.prompt_build_notes enable row level security;
create policy "Members read build notes" on public.prompt_build_notes for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add build notes" on public.prompt_build_notes for insert to authenticated with check (
  private.is_workspace_member(workspace_id)
  and exists (select 1 from public.brand_prompts p where p.id = prompt_id and p.workspace_id = prompt_build_notes.workspace_id and p.brand_id = prompt_build_notes.brand_id)
);
create policy "Members change build notes" on public.prompt_build_notes for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
