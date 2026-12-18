\set ON_ERROR_STOP 0
\pset format unaligned
\pset tuples_only on
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@x.com','{"full_name":"Ann Owner","workspace_name":"Call Dillon"}'),
 ('00000000-0000-0000-0000-00000000000c','s@x.com','{"full_name":"Sal Rep"}'),
 ('00000000-0000-0000-0000-00000000000b','b@x.com','{"full_name":"Bea Other","workspace_name":"Other agency"}'),
 ('00000000-0000-0000-0000-0000000000ad','ad@x.com','{"full_name":"Admin"}');
insert into private.platform_admins values ('00000000-0000-0000-0000-0000000000ad');
create temp table ids as select (select id from public.workspaces where name='Call Dillon') wa, (select id from public.workspaces where name='Other agency') wb;
grant select on ids to authenticated;
insert into public.workspace_members select wa, '00000000-0000-0000-0000-00000000000c', 'salesperson' from ids;
insert into public.brands (id, workspace_id, name, place_id) select '20000000-0000-0000-0000-000000000001', wa, 'DJ Gallery', 'place1' from ids;
insert into public.contacts (workspace_id, brand_id, full_name) select wa, '20000000-0000-0000-0000-000000000001', 'Maria' from ids;
insert into public.projects (id, workspace_id, brand_id, name) select '30000000-0000-0000-0000-000000000001', wa, '20000000-0000-0000-0000-000000000001', 'Website redesign' from ids;
insert into public.previews (id, workspace_id, project_id, website_url, share_slug, status, settings) select '40000000-0000-0000-0000-000000000001', wa, '30000000-0000-0000-0000-000000000001', 'https://dj.com', 'djgallery1', 'published', '{"components":[1,2]}' from ids;
insert into public.preview_responses (workspace_id, preview_id, kind, payload) select wa, '40000000-0000-0000-0000-000000000001', 'comment', '{}' from ids;

\echo == salesperson cannot trash, cannot hard delete, cannot set deleted_at
set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000c';
select public.move_to_trash('project', '30000000-0000-0000-0000-000000000001');
delete from public.projects where id = '30000000-0000-0000-0000-000000000001' returning 'HARD DELETED';
update public.projects set deleted_at = now() where id = '30000000-0000-0000-0000-000000000001';
select 'deleted_at after rep update: ' || coalesce(deleted_at::text, 'null') from public.projects;
\echo == salesperson duplicates project
select 'dup ok' from (select public.duplicate_project('30000000-0000-0000-0000-000000000001')) x;
select name || ' | previews ' || (select count(*) from public.previews v where v.project_id = p.id) from public.projects p order by created_at;
select status || ' ' || (share_slug <> 'djgallery1') || ' ' || settings::text || ' responses=' || (select count(*) from public.preview_responses r where r.preview_id = v.id) from public.previews v order by created_at;
\echo == agency B cannot see, trash or duplicate A
reset role; set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000b';
select public.move_to_trash('brand', '20000000-0000-0000-0000-000000000001');
select public.duplicate_project('30000000-0000-0000-0000-000000000001');
select 'B sees brands: ' || count(*) from public.brands;
\echo == owner trashes brand: link stops
reset role; set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000a';
select 'trashed' from (select public.move_to_trash('brand', '20000000-0000-0000-0000-000000000001')) x;
select count(*) || ' projects trashed with brand' from public.projects where deleted_at is not null;
select 'shared preview: ' || coalesce(public.get_shared_preview('djgallery1')::text, 'null');
update public.previews set status='published' where id='40000000-0000-0000-0000-000000000001';
select kind || ' ' || name || ' items=' || items from public.list_trash((select wa from ids));
delete from public.brands where id = '20000000-0000-0000-0000-000000000001' returning 'OWNER HARD DELETED';
\echo == owner restores brand
select public.restore_from_trash('brand', '20000000-0000-0000-0000-000000000001');
select status || ' ' || coalesce(deleted_at::text,'live') from public.previews where id='40000000-0000-0000-0000-000000000001';
select 'shared preview back: ' || (public.get_shared_preview('djgallery1') is not null);
\echo == project trashed separately then brand: restore brand leaves project in trash
select 'p' from (select public.move_to_trash('project', (select id from public.projects where name like '%(copy)'))) x;
select 'b' from (select public.move_to_trash('brand', '20000000-0000-0000-0000-000000000001')) x;
select kind || ' ' || name from public.list_trash((select wa from ids)) order by 1;
select public.restore_from_trash('brand', '20000000-0000-0000-0000-000000000001');
select name || ' ' || coalesce(deleted_at::text,'live') is not null, name, deleted_at is null from public.projects order by created_at;
\echo == owner cannot purge, cannot trash agency, cannot copy across agencies
select public.purge_from_trash('project', (select id from public.projects where name like '%(copy)'));
select public.move_to_trash('agency', (select wa from ids));
\echo == admin: duplicate brand to agency B, create agency, change owner, trash agency, purge
reset role; set role authenticated; set request.uid = '00000000-0000-0000-0000-0000000000ad';
select 'copied brand' from (select public.duplicate_brand('20000000-0000-0000-0000-000000000001', (select wb from ids))) x;
select b.name || ' place=' || coalesce(b.place_id,'null') || ' contacts=' || (select count(*) from public.contacts c where c.brand_id=b.id) || ' projects=' || (select count(*) from public.projects p where p.brand_id=b.id) from public.brands b where workspace_id=(select wb from ids);
select 'new agency ' || name from public.workspaces where id = public.admin_create_agency('Fresh Agency', 'b@x.com');
select public.admin_create_agency('Nobody', 'nobody@x.com');
select public.admin_set_agency_owner((select wb from ids), 'a@x.com');
select user_id || ' ' || role from public.workspace_members where workspace_id=(select wb from ids) order by role;
select 'agency trashed' from (select public.move_to_trash('agency', (select wb from ids))) x;
select count(*) || ' agencies listed' from public.admin_agencies();
reset role; set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000b';
select 'B now sees workspace rows: ' || count(*) from public.workspaces where id = (select wb from ids);
reset role; set role authenticated; set request.uid = '00000000-0000-0000-0000-0000000000ad';
select kind || ' ' || name || ' items=' || items from public.list_trash();
select public.purge_from_trash('project', (select id from public.projects where name like '%(copy)'));
select count(*) || ' copy projects left' from public.projects where name like '%(copy)';
select public.restore_from_trash('agency', (select wb from ids));
select count(*) || ' agencies listed after restore' from public.admin_agencies();
select public.move_to_trash('agency', (select wb from ids));
select public.purge_from_trash('agency', (select wb from ids));
select count(*) || ' agency B rows left' from public.workspaces where id = (select wb from ids);
