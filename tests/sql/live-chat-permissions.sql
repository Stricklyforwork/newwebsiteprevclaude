-- Live chat permission checks. Expected: anon sees 0 rows, agency B sees 0 and cannot reply,
-- team cannot pose as the visitor or edit visitor details, platform admin sees every agency.
\set ON_ERROR_STOP 0
-- customer (anon) checks status: nobody online
set role anon;
select public.chat_status('djgallery1', 'visitor-aaaaaaaaaaaaaaaaaaaa') as s1;
select public.chat_send('djgallery1', 'visitor-aaaaaaaaaaaaaaaaaaaa', 'Hi, can I change the logo?', 'Maria', 'maria@dj.com') as sent;
select public.chat_send('djgallery1', 'visitor-aaaaaaaaaaaaaaaaaaaa', 'Also the color', null, 'bad') as sent2;
-- anon cannot read tables directly
select count(*) as anon_sees from public.chat_messages;
select count(*) as anon_conv from public.chat_conversations;
-- another visitor cannot read Maria's thread
select public.chat_thread('djgallery1', 'visitor-bbbbbbbbbbbbbbbbbbbb') as other_visitor;
reset role;
-- agency A member goes online and replies
set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000a';
insert into public.chat_agents (workspace_id, user_id, available) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000a', true);
select visitor_name, visitor_email, team_unread, last_message from public.chat_conversations;
insert into public.chat_messages (conversation_id, workspace_id, sender, author_id, body) select id, workspace_id, 'team', '00000000-0000-0000-0000-00000000000a', 'Sure, send it over' from public.chat_conversations;
select team_unread, visitor_unread, last_sender from public.chat_conversations;
-- cannot pose as visitor
insert into public.chat_messages (conversation_id, workspace_id, sender, author_id, body) select id, workspace_id, 'visitor', null, 'fake' from public.chat_conversations;
-- cannot change visitor email
update public.chat_conversations set visitor_email = 'x@y.z';
update public.chat_conversations set status = 'closed' returning status;
reset role;
-- customer sees status online and reply
set role anon;
select public.chat_status('djgallery1', 'visitor-aaaaaaaaaaaaaaaaaaaa') as s2;
select public.chat_thread('djgallery1', 'visitor-aaaaaaaaaaaaaaaaaaaa') as thread;
select public.chat_status('djgallery1', 'visitor-aaaaaaaaaaaaaaaaaaaa') as s3_unread_cleared;
select public.chat_status('otherslug1') as other_agency_offline;
reset role;
-- agency B cannot see agency A chats, cannot reply into it
set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000b';
select count(*) as b_sees from public.chat_conversations;
insert into public.chat_messages (conversation_id, workspace_id, sender, author_id, body) values ((select id from public.chat_conversations limit 1), '10000000-0000-0000-0000-000000000002', 'team', '00000000-0000-0000-0000-00000000000b', 'sneaky');
reset role;
insert into public.chat_messages (conversation_id, workspace_id, sender, author_id, body) select id, '10000000-0000-0000-0000-000000000002', 'team', '00000000-0000-0000-0000-00000000000b', 'sneaky as owner' from public.chat_conversations;
set role authenticated; set request.uid = '00000000-0000-0000-0000-00000000000b';
select public.chat_send('otherslug1', 'visitor-cccccccccccccccccccc', 'hello other', null, null) is not null as b_customer_sent;
-- try insert with real conv id but workspace B (trigger should override to A then RLS refuse)
insert into public.chat_messages (conversation_id, workspace_id, sender, author_id, body) select '00000000-0000-0000-0000-000000000000'::uuid, '10000000-0000-0000-0000-000000000002', 'team', '00000000-0000-0000-0000-00000000000b', 'x';
reset role;
-- admin sees all
set role authenticated; set request.uid = '00000000-0000-0000-0000-0000000000ad';
select count(*) as admin_sees from public.chat_conversations;
reset role;
select workspace_id, sender, author_name, body from public.chat_messages order by created_at;
