-- Live chat between an agency and the customers on its preview links.
--
-- Who sees what:
--   * Agency members read and answer every conversation in their agency
--     (all brands). Row level security through private.is_workspace_member.
--   * Platform admins pass private.is_workspace_member for every agency, so
--     they can read every conversation on the platform.
--   * A customer is not signed in. They reach only their own conversation
--     through the security definer functions below, using the published share
--     slug plus the random visitor id kept in their browser.
--
-- Who answers: today a team member. chat_conversations.handler and the
-- 'ai' and 'responder' sender kinds are reserved for an AI fallback and for
-- on-call people from Remote Roster later, so those can join without a new table.
-- Adds only. Nothing existing changes.

create table if not exists public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  preview_id uuid not null,
  brand_id uuid,
  visitor_id text not null check (char_length(visitor_id) between 20 and 100),
  visitor_name text check (char_length(visitor_name) <= 120),
  visitor_email text check (char_length(visitor_email) <= 320),
  status text not null default 'open' check (status in ('open', 'closed')),
  handler text not null default 'team' check (handler in ('team', 'ai', 'remote_roster')),
  last_message text check (char_length(last_message) <= 200),
  last_sender text,
  last_message_at timestamptz not null default now(),
  team_unread integer not null default 0 check (team_unread >= 0),
  visitor_unread integer not null default 0 check (visitor_unread >= 0),
  created_at timestamptz not null default now(),
  unique (preview_id, visitor_id),
  foreign key (preview_id, workspace_id) references public.previews(id, workspace_id) on delete cascade,
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index if not exists chat_conversations_ws_idx on public.chat_conversations(workspace_id, last_message_at desc);
create index if not exists chat_conversations_brand_idx on public.chat_conversations(brand_id, workspace_id);
create index if not exists chat_conversations_recent_idx on public.chat_conversations(last_message_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  -- visitor: the customer. team: an agency member. ai and responder: reserved.
  -- system: notes like "Chat closed".
  sender text not null check (sender in ('visitor', 'team', 'ai', 'responder', 'system')),
  author_id uuid references auth.users(id) on delete set null,
  author_name text check (char_length(author_name) <= 120),
  -- Id of the outside person or bot that wrote it (Remote Roster, AI), for later.
  external_ref text check (char_length(external_ref) <= 200),
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_conv_idx on public.chat_messages(conversation_id, created_at);
create index if not exists chat_messages_ws_idx on public.chat_messages(workspace_id, created_at desc);
create index if not exists chat_messages_author_idx on public.chat_messages(author_id);

-- Who on the team can take chats right now. available is the switch in the
-- Chat page. last_seen is refreshed every minute while the app is open, so
-- closing the app takes you offline within a few minutes.
create table if not exists public.chat_agents (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  available boolean not null default false,
  last_seen timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists chat_agents_user_idx on public.chat_agents(user_id);

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_agents enable row level security;

create policy "Members read conversations" on public.chat_conversations for select to authenticated
  using (private.is_workspace_member(workspace_id));
-- Members change only the status and their unread count. Column grants below.
create policy "Members update conversations" on public.chat_conversations for update to authenticated
  using (private.is_workspace_member(workspace_id)) with check (private.is_workspace_member(workspace_id));
revoke insert, update, delete on public.chat_conversations from anon, authenticated;
grant update (status, team_unread) on public.chat_conversations to authenticated;

create policy "Members read messages" on public.chat_messages for select to authenticated
  using (private.is_workspace_member(workspace_id));
-- Members write only as themselves, as the team.
create policy "Members reply" on public.chat_messages for insert to authenticated
  with check (sender = 'team' and author_id = (select auth.uid()) and private.is_workspace_member(workspace_id));
revoke update, delete on public.chat_messages from anon, authenticated;
revoke insert on public.chat_messages from anon;

create policy "Members read who is available" on public.chat_agents for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy "Members add themselves" on public.chat_agents for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_workspace_member(workspace_id));
create policy "Members update themselves" on public.chat_agents for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and private.is_workspace_member(workspace_id));
create policy "Members remove themselves" on public.chat_agents for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.chat_agents from anon;

-- Before a message saves: take the agency from the conversation and the
-- author's name from their profile, so neither can be faked.
create or replace function private.chat_message_fill()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select c.workspace_id into new.workspace_id from public.chat_conversations c where c.id = new.conversation_id;
  if new.workspace_id is null then
    raise exception 'Conversation not found';
  end if;
  if new.sender = 'team' then
    select coalesce(nullif(trim(p.full_name), ''), 'Team') into new.author_name from public.profiles p where p.id = new.author_id;
    new.author_name := coalesce(new.author_name, 'Team');
  end if;
  new.body := trim(new.body);
  new.created_at := now();
  return new;
end $$;
revoke execute on function private.chat_message_fill() from public, anon, authenticated;

drop trigger if exists chat_messages_fill on public.chat_messages;
create trigger chat_messages_fill before insert on public.chat_messages
  for each row execute function private.chat_message_fill();

-- After a message saves: keep the conversation's preview line and unread counts current.
create or replace function private.chat_message_after()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_conversations c set
    last_message = left(new.body, 200),
    last_sender = new.sender,
    last_message_at = new.created_at,
    status = case when new.sender = 'visitor' then 'open' else c.status end,
    team_unread = case when new.sender = 'visitor' then c.team_unread + 1 when new.sender = 'team' then 0 else c.team_unread end,
    visitor_unread = case when new.sender in ('team', 'ai', 'responder') then c.visitor_unread + 1 else c.visitor_unread end
  where c.id = new.conversation_id;
  return new;
end $$;
revoke execute on function private.chat_message_after() from public, anon, authenticated;

drop trigger if exists chat_messages_after on public.chat_messages;
create trigger chat_messages_after after insert on public.chat_messages
  for each row execute function private.chat_message_after();

-- Is anyone on this agency's team taking chats right now?
create or replace function private.chat_online(ws uuid)
returns table (first_name text)
language sql stable security definer set search_path = '' as $$
  select split_part(coalesce(nullif(trim(p.full_name), ''), 'Team'), ' ', 1)
  from public.chat_agents a
  left join public.profiles p on p.id = a.user_id
  where a.workspace_id = ws and a.available and a.last_seen > now() - interval '3 minutes'
  order by a.last_seen desc
  limit 3;
$$;
revoke execute on function private.chat_online(uuid) from public, anon, authenticated;

-- Customer: is chat open on this link? Returns only first names of who is online.
create or replace function public.chat_status(p_slug text, p_visitor_id text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_preview uuid;
  v_ws uuid;
  v_names jsonb;
  v_unread integer := 0;
  v_has boolean := false;
begin
  select v.id, v.workspace_id into v_preview, v_ws from public.previews v
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    return jsonb_build_object('available', false, 'online', '[]'::jsonb, 'unread', 0, 'has_conversation', false);
  end if;
  select coalesce(jsonb_agg(o.first_name), '[]'::jsonb) into v_names from private.chat_online(v_ws) o;
  if char_length(coalesce(p_visitor_id, '')) >= 20 then
    select c.visitor_unread, true into v_unread, v_has from public.chat_conversations c
      where c.preview_id = v_preview and c.visitor_id = left(p_visitor_id, 100);
  end if;
  return jsonb_build_object('available', jsonb_array_length(v_names) > 0, 'online', v_names, 'unread', coalesce(v_unread, 0), 'has_conversation', coalesce(v_has, false));
end $$;
revoke all on function public.chat_status(text, text) from public;
grant execute on function public.chat_status(text, text) to anon, authenticated;

-- Customer: send a message. Starts the conversation on the first message.
create or replace function public.chat_send(p_slug text, p_visitor_id text, p_body text, p_name text default null, p_email text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_preview uuid;
  v_ws uuid;
  v_brand uuid;
  v_conv uuid;
  v_body text := trim(coalesce(p_body, ''));
  v_name text := left(nullif(trim(coalesce(p_name, '')), ''), 120);
  v_email text := left(nullif(trim(coalesce(p_email, '')), ''), 320);
  v_row public.chat_messages;
begin
  if char_length(v_body) = 0 then
    raise exception 'Write a message first';
  end if;
  if char_length(v_body) > 4000 then
    raise exception 'Message is too long';
  end if;
  if char_length(coalesce(p_visitor_id, '')) < 20 then
    raise exception 'Missing visitor';
  end if;
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    v_email := null;
  end if;
  select v.id, v.workspace_id, pr.brand_id into v_preview, v_ws, v_brand
    from public.previews v join public.projects pr on pr.id = v.project_id
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    raise exception 'Preview not found';
  end if;

  select c.id into v_conv from public.chat_conversations c where c.preview_id = v_preview and c.visitor_id = left(p_visitor_id, 100);
  if v_conv is null then
    -- A brake on new conversations from one link.
    if (select count(*) from public.chat_conversations c where c.preview_id = v_preview and c.created_at > now() - interval '1 hour') >= 60 then
      raise exception 'Too many chats right now, try again shortly';
    end if;
    insert into public.chat_conversations (workspace_id, preview_id, brand_id, visitor_id, visitor_name, visitor_email)
      values (v_ws, v_preview, v_brand, left(p_visitor_id, 100), v_name, v_email)
      on conflict (preview_id, visitor_id) do nothing
      returning id into v_conv;
    if v_conv is null then
      select c.id into v_conv from public.chat_conversations c where c.preview_id = v_preview and c.visitor_id = left(p_visitor_id, 100);
    end if;
  else
    if (select count(*) from public.chat_messages m where m.conversation_id = v_conv and m.sender = 'visitor' and m.created_at > now() - interval '1 minute') >= 20 then
      raise exception 'Too many messages, try again shortly';
    end if;
    update public.chat_conversations c set
      visitor_name = coalesce(v_name, c.visitor_name),
      visitor_email = coalesce(v_email, c.visitor_email)
    where c.id = v_conv;
  end if;

  insert into public.chat_messages (conversation_id, workspace_id, sender, body)
    values (v_conv, v_ws, 'visitor', v_body)
    returning * into v_row;
  return jsonb_build_object('id', v_row.id, 'sender', v_row.sender, 'author_name', v_row.author_name, 'body', v_row.body, 'created_at', v_row.created_at);
end $$;
revoke all on function public.chat_send(text, text, text, text, text) from public;
grant execute on function public.chat_send(text, text, text, text, text) to anon, authenticated;

-- Customer: read their own conversation. Marks the team's messages read.
create or replace function public.chat_thread(p_slug text, p_visitor_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_preview uuid;
  v_conv public.chat_conversations;
  v_msgs jsonb;
begin
  if char_length(coalesce(p_visitor_id, '')) < 20 then
    return jsonb_build_object('status', null, 'messages', '[]'::jsonb);
  end if;
  select v.id into v_preview from public.previews v
    where v.share_slug = p_slug and v.status = 'published' and char_length(p_slug) >= 8;
  if v_preview is null then
    return jsonb_build_object('status', null, 'messages', '[]'::jsonb);
  end if;
  select * into v_conv from public.chat_conversations c where c.preview_id = v_preview and c.visitor_id = left(p_visitor_id, 100);
  if v_conv.id is null then
    return jsonb_build_object('status', null, 'messages', '[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'sender', m.sender, 'author_name', m.author_name, 'body', m.body, 'created_at', m.created_at) order by m.created_at), '[]'::jsonb)
    into v_msgs
    from (select * from public.chat_messages m where m.conversation_id = v_conv.id order by m.created_at desc limit 200) m;
  if v_conv.visitor_unread > 0 then
    update public.chat_conversations set visitor_unread = 0 where id = v_conv.id;
  end if;
  return jsonb_build_object('status', v_conv.status, 'messages', v_msgs);
end $$;
revoke all on function public.chat_thread(text, text) from public;
grant execute on function public.chat_thread(text, text) to anon, authenticated;

-- Live updates for the agency inbox. Row level security still applies.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_messages') then
      alter publication supabase_realtime add table public.chat_messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_conversations') then
      alter publication supabase_realtime add table public.chat_conversations;
    end if;
  end if;
end $$;
