-- Keep security-definer helpers out of the public API schema.
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.is_workspace_member(uuid) set schema private;
alter function public.is_workspace_admin(uuid) set schema private;
alter function public.handle_new_user() set schema private;
