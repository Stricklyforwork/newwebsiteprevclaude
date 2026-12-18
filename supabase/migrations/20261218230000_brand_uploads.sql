-- The business's own logo and photos, uploaded by the agency. Used in prompts as is,
-- or as a source for new generated images. Files live in prompt-images under <workspace>/<brand>/uploads/.
create table if not exists public.brand_uploads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  brand_id uuid not null,
  storage_path text not null check (char_length(storage_path) between 10 and 300),
  role text not null default 'photo' check (role in ('logo', 'photo', 'team', 'product', 'interior', 'exterior', 'work')),
  use text not null default 'as_is' check (use in ('as_is', 'regenerate')),
  note text not null default '' check (char_length(note) <= 300),
  width integer,
  height integer,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade,
  check (storage_path like workspace_id::text || '/' || brand_id::text || '/uploads/%')
);
create index if not exists brand_uploads_brand_idx on public.brand_uploads (brand_id, created_at);
alter table public.brand_uploads enable row level security;

drop policy if exists "Members read brand uploads" on public.brand_uploads;
create policy "Members read brand uploads" on public.brand_uploads for select to authenticated using (private.is_workspace_member(workspace_id));
drop policy if exists "Members add brand uploads" on public.brand_uploads;
create policy "Members add brand uploads" on public.brand_uploads for insert to authenticated with check (private.is_workspace_member(workspace_id));
drop policy if exists "Members edit brand uploads" on public.brand_uploads;
create policy "Members edit brand uploads" on public.brand_uploads for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
drop policy if exists "Members remove brand uploads" on public.brand_uploads;
create policy "Members remove brand uploads" on public.brand_uploads for delete to authenticated using (private.is_workspace_member(workspace_id));

grant select, insert, update, delete on public.brand_uploads to authenticated;
