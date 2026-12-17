-- Team replies to customer feedback. The customer sees the reply the next
-- time they open their link (same browser), under "Your comments".
alter table public.preview_responses
  add column if not exists reply text check (char_length(reply) <= 2000),
  add column if not exists replied_at timestamptz,
  add column if not exists replied_by uuid references auth.users(id) on delete set null;

-- A visitor's own comments and the team's replies. The visitor id is a random
-- id kept in that visitor's browser, so only they can list their own items.
create or replace function public.my_preview_feedback(p_slug text, p_visitor_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'kind', r.kind, 'message', r.data ->> 'message', 'created_at', r.created_at,
    'reply', r.reply, 'replied_at', r.replied_at, 'resolved', r.status = 'resolved'
  ) order by r.created_at desc), '[]'::jsonb)
  from (
    select r.* from public.preview_responses r
    join public.previews v on v.id = r.preview_id
    where v.share_slug = p_slug and v.status = 'published'
      and char_length(coalesce(p_visitor_id, '')) >= 20 and r.visitor_id = left(p_visitor_id, 100)
      and r.kind in ('comment', 'feedback', 'changes', 'chat', 'screenshot')
    order by r.created_at desc
    limit 50
  ) r
$$;
revoke all on function public.my_preview_feedback(text, text) from public;
grant execute on function public.my_preview_feedback(text, text) to anon, authenticated;
