-- Reusable forms and offers, and a private bucket for feedback images.
create table public.saved_components (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  kind text not null check (kind in ('form','offer')),
  name text not null check (char_length(name) between 1 and 200),
  component jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saved_components_ws_idx on public.saved_components(workspace_id, kind);
create index saved_components_created_by_idx on public.saved_components(created_by);
create trigger saved_components_updated before update on public.saved_components for each row execute function public.set_updated_at();
alter table public.saved_components enable row level security;
create policy "Members read saved components" on public.saved_components for select to authenticated using (private.is_workspace_member(workspace_id));
create policy "Members add saved components" on public.saved_components for insert to authenticated with check (private.is_workspace_member(workspace_id));
create policy "Members edit saved components" on public.saved_components for update to authenticated using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
create policy "Members delete saved components" on public.saved_components for delete to authenticated using (private.is_workspace_member(workspace_id));

-- Files live under <workspace_id>/<preview_id>/. Customers upload only through the upload-feedback-image edge function.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback-uploads', 'feedback-uploads', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Members view feedback uploads" on storage.objects for select to authenticated
  using (bucket_id = 'feedback-uploads' and private.is_workspace_member(((storage.foldername(name))[1])::uuid));
create policy "Members delete feedback uploads" on storage.objects for delete to authenticated
  using (bucket_id = 'feedback-uploads' and private.is_workspace_member(((storage.foldername(name))[1])::uuid));
