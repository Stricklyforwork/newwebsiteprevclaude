/**
 * Live chat between an agency and the customers on its preview links.
 *
 * Agency side: members read and answer every conversation in their agency.
 * Platform admins can read every agency's conversations.
 * Customer side: no sign-in. A customer reaches only their own conversation
 * through chat_status, chat_send and chat_thread, using the share slug and the
 * random visitor id kept in their browser.
 *
 * Tables: chat_conversations, chat_messages, chat_agents
 * (supabase/migrations/20261218213000_live_chat.sql).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase as typed } from '../lib/supabase'
import { demoBrands, demoPreviews, demoProjects, demoWorkspaces } from './demo'

// The chat tables are not in database.types yet. Use the client untyped here only.
const supabase = typed as unknown as SupabaseClient | null

export type ChatSender = 'visitor' | 'team' | 'ai' | 'responder' | 'system'
export type ChatMessage = { id: string; sender: ChatSender; author_name: string | null; body: string; created_at: string }
export type ChatStatus = 'open' | 'closed'
export type Conversation = {
  id: string
  workspace_id: string
  preview_id: string
  brand_id: string | null
  visitor_id: string
  visitor_name: string | null
  visitor_email: string | null
  status: ChatStatus
  /** Who answers. Only 'team' today. 'ai' and 'remote_roster' are reserved. */
  handler: 'team' | 'ai' | 'remote_roster'
  last_message: string | null
  last_sender: ChatSender | null
  last_message_at: string
  team_unread: number
  visitor_unread: number
  created_at: string
  brand: { name: string } | null
  agency: { name: string } | null
  preview: { label: string; website_url: string; project_id: string } | null
}

/** A teammate counts as online for this long after their last heartbeat. */
export const ONLINE_WINDOW_MS = 3 * 60_000

/* ---------- Demo store ---------- */

const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()
const brandFor = (previewId: string) => {
  const v = demoPreviews.find((p) => p.id === previewId)
  const pr = v && demoProjects.find((p) => p.id === v.project_id)
  return pr ? demoBrands.find((b) => b.id === pr.brand_id) ?? null : null
}
function demoConv(id: string, previewId: string, name: string | null, email: string | null, workspaceId = 'ws-1'): Conversation {
  const v = demoPreviews.find((p) => p.id === previewId)!
  const b = brandFor(previewId)
  return {
    id, workspace_id: workspaceId, preview_id: previewId, brand_id: b?.id ?? null, visitor_id: `visitor-${id}-0000000000000000`, visitor_name: name, visitor_email: email,
    status: 'open', handler: 'team', last_message: null, last_sender: null, last_message_at: minsAgo(0), team_unread: 0, visitor_unread: 0, created_at: minsAgo(0),
    brand: b ? { name: b.name } : null, agency: { name: demoWorkspaces.find((w) => w.id === workspaceId)?.name ?? 'Agency' }, preview: { label: v.label, website_url: v.website_url, project_id: v.project_id },
  }
}
const demoStore = {
  available: true,
  conversations: [
    demoConv('dc-1', 'pv-1', 'Maria Lopez', 'maria@diamondjewelrygallery.com'),
    demoConv('dc-2', 'pv-3', 'Derek Shaw', 'derek@oasiscryo.com'),
    demoConv('dc-3', 'pv-2', null, null),
    { ...demoConv('dc-4', 'pv-2', 'Sam Patel', null, 'ws-2'), brand: { name: 'Patel Plumbing' } },
  ] as Conversation[],
  messages: new Map<string, ChatMessage[]>(),
}
function seed(convId: string, rows: Array<[ChatSender, string, number]>) {
  const msgs = rows.map(([sender, body, m], i) => ({ id: `${convId}-m${i}`, sender, author_name: sender === 'team' ? 'Alex Rivera' : null, body, created_at: minsAgo(m) }))
  demoStore.messages.set(convId, msgs)
  const c = demoStore.conversations.find((x) => x.id === convId)!
  const last = msgs[msgs.length - 1]
  Object.assign(c, { last_message: last.body, last_sender: last.sender, last_message_at: last.created_at, created_at: msgs[0].created_at, team_unread: msgs.filter((x, i) => x.sender === 'visitor' && i > msgs.map((y) => y.sender).lastIndexOf('team')).length })
}
seed('dc-1', [
  ['visitor', 'Hi! I love the new homepage. Can the logo be a little bigger on phones?', 9],
  ['team', 'Hi Maria, yes. I will bump it up today and send you the update.', 7],
  ['visitor', 'Perfect. Also, is the engagement ring page part of the $2,000 package?', 1],
])
seed('dc-2', [
  ['visitor', 'Do you also do the booking calendar? We use Mindbody right now.', 42],
  ['team', 'We do. I added it as an option on your pricing page.', 38],
])
seed('dc-3', [['visitor', 'Is this the final color or can we try a darker green?', 120]])
seed('dc-4', [['visitor', 'When would the site go live if we sign this week?', 15]])
demoStore.conversations[1].status = 'closed'

const wait = (ms = 150) => new Promise((r) => setTimeout(r, ms))
const fail = (error: { message: string } | null) => {
  if (error) throw new Error(error.message)
}

/* ---------- Agency side ---------- */

const convSelect = '*, brand:brands(name), agency:workspaces(name), preview:previews(label, website_url, project_id)'

/** Conversations for one agency, or for every agency when workspaceId is null (platform admins). */
export async function listConversations(opts: { workspaceId: string | null; brandId?: string | null }): Promise<Conversation[]> {
  if (!supabase) {
    await wait()
    return demoStore.conversations
      .filter((c) => (opts.workspaceId ? c.workspace_id === opts.workspaceId : true) && (opts.brandId ? c.brand_id === opts.brandId : true))
      .map((c) => ({ ...c }))
      .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
  }
  let q = supabase.from('chat_conversations').select(convSelect).order('last_message_at', { ascending: false }).limit(200)
  if (opts.workspaceId) q = q.eq('workspace_id', opts.workspaceId)
  if (opts.brandId) q = q.eq('brand_id', opts.brandId)
  const { data, error } = await q
  fail(error)
  return (data ?? []) as Conversation[]
}

export async function listMessages(conversationId: string): Promise<ChatMessage[]> {
  if (!supabase) {
    await wait(80)
    return [...(demoStore.messages.get(conversationId) ?? [])]
  }
  const { data, error } = await supabase
    .from('chat_messages')
    .select('id, sender, author_name, body, created_at')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(500)
  fail(error)
  return (data ?? []) as ChatMessage[]
}

export async function sendReply(conversationId: string, body: string, authorName: string): Promise<ChatMessage> {
  const text = body.trim()
  if (!supabase) {
    await wait(80)
    const m: ChatMessage = { id: crypto.randomUUID(), sender: 'team', author_name: authorName, body: text, created_at: new Date().toISOString() }
    demoStore.messages.set(conversationId, [...(demoStore.messages.get(conversationId) ?? []), m])
    const c = demoStore.conversations.find((x) => x.id === conversationId)
    if (c) Object.assign(c, { last_message: text.slice(0, 200), last_sender: 'team', last_message_at: m.created_at, team_unread: 0, visitor_unread: c.visitor_unread + 1 })
    return m
  }
  const { data: u } = await supabase.auth.getUser()
  const c = await supabase.from('chat_conversations').select('workspace_id').eq('id', conversationId).single()
  fail(c.error)
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({ conversation_id: conversationId, workspace_id: c.data!.workspace_id, sender: 'team', author_id: u.user?.id, body: text })
    .select('id, sender, author_name, body, created_at')
    .single()
  fail(error)
  return data as ChatMessage
}

export async function markRead(conversationId: string) {
  if (!supabase) {
    const c = demoStore.conversations.find((x) => x.id === conversationId)
    if (c) c.team_unread = 0
    return
  }
  const { error } = await supabase.from('chat_conversations').update({ team_unread: 0 }).eq('id', conversationId).gt('team_unread', 0)
  fail(error)
}

export async function setConversationStatus(conversationId: string, status: ChatStatus) {
  if (!supabase) {
    const c = demoStore.conversations.find((x) => x.id === conversationId)
    if (c) c.status = status
    return
  }
  const { error } = await supabase.from('chat_conversations').update({ status }).eq('id', conversationId)
  fail(error)
}

/** Unread customer messages across the agency. */
export async function unreadCount(workspaceId: string): Promise<number> {
  if (!supabase) return demoStore.conversations.filter((c) => c.workspace_id === workspaceId).reduce((n, c) => n + c.team_unread, 0)
  const { data, error } = await supabase.from('chat_conversations').select('team_unread').eq('workspace_id', workspaceId).gt('team_unread', 0).limit(500)
  if (error) return 0
  return (data ?? []).reduce((n: number, r: { team_unread: number }) => n + r.team_unread, 0)
}

/** My "Available for chat" switch in this agency. */
export async function getAvailability(workspaceId: string): Promise<boolean> {
  if (!supabase) return demoStore.available
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) return false
  const { data } = await supabase.from('chat_agents').select('available').eq('workspace_id', workspaceId).eq('user_id', u.user.id).maybeSingle()
  return !!data?.available
}

/** Turns the switch on or off. Also counts as a heartbeat. */
export async function setAvailability(workspaceId: string, available: boolean) {
  if (!supabase) {
    demoStore.available = available
    return
  }
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) return
  const { error } = await supabase
    .from('chat_agents')
    .upsert({ workspace_id: workspaceId, user_id: u.user.id, available, last_seen: new Date().toISOString() }, { onConflict: 'workspace_id,user_id' })
  fail(error)
}

/** Keeps me online while the app is open. Only touches an existing row. */
export async function chatHeartbeat(workspaceId: string) {
  if (!supabase) return
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) return
  await supabase.from('chat_agents').update({ last_seen: new Date().toISOString() }).eq('workspace_id', workspaceId).eq('user_id', u.user.id)
}

/** How many teammates (including me) are taking chats now. */
export async function onlineCount(workspaceId: string): Promise<number> {
  if (!supabase) return demoStore.available ? 1 : 0
  const since = new Date(Date.now() - ONLINE_WINDOW_MS).toISOString()
  const { count } = await supabase.from('chat_agents').select('user_id', { count: 'exact', head: true }).eq('workspace_id', workspaceId).eq('available', true).gt('last_seen', since)
  return count ?? 0
}

/**
 * Calls onChange whenever a message or conversation changes in this agency
 * (or anywhere, for platform admins with workspaceId null). Returns a stop function.
 */
export function watchChat(workspaceId: string | null, onChange: () => void): () => void {
  if (!supabase) return () => {}
  const filter = workspaceId ? { filter: `workspace_id=eq.${workspaceId}` } : {}
  const ch = supabase
    .channel(`chat-${workspaceId ?? 'all'}-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_messages', ...filter }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_conversations', ...filter }, onChange)
    .subscribe()
  return () => {
    void supabase!.removeChannel(ch)
  }
}

/* ---------- Customer side (no sign-in) ---------- */

export type CustomerChatStatus = { available: boolean; online: string[]; unread: number; has_conversation: boolean }

export async function customerChatStatus(slug: string, visitorId: string): Promise<CustomerChatStatus> {
  if (!supabase) {
    const c = demoStore.conversations.find((x) => x.visitor_id === visitorId)
    return { available: demoStore.available, online: demoStore.available ? ['Alex'] : [], unread: c?.visitor_unread ?? 0, has_conversation: !!c }
  }
  const { data, error } = await supabase.rpc('chat_status', { p_slug: slug, p_visitor_id: visitorId })
  if (error || !data) return { available: false, online: [], unread: 0, has_conversation: false }
  return data as CustomerChatStatus
}

export async function customerThread(slug: string, visitorId: string): Promise<{ status: ChatStatus | null; messages: ChatMessage[] }> {
  if (!supabase) {
    const c = demoStore.conversations.find((x) => x.visitor_id === visitorId)
    if (c) c.visitor_unread = 0
    return { status: c?.status ?? null, messages: c ? [...(demoStore.messages.get(c.id) ?? [])] : [] }
  }
  const { data, error } = await supabase.rpc('chat_thread', { p_slug: slug, p_visitor_id: visitorId })
  fail(error)
  return (data as { status: ChatStatus | null; messages: ChatMessage[] }) ?? { status: null, messages: [] }
}

export async function customerSend(slug: string, visitorId: string, body: string, who: { name?: string | null; email?: string | null }): Promise<ChatMessage> {
  if (!supabase) {
    await wait(120)
    let c = demoStore.conversations.find((x) => x.visitor_id === visitorId)
    if (!c) {
      const v = demoPreviews.find((p) => p.share_slug === slug) ?? demoPreviews[0]
      c = { ...demoConv(`dc-${Date.now()}`, v.id, who.name || null, who.email || null), visitor_id: visitorId }
      demoStore.conversations.unshift(c)
    }
    const m: ChatMessage = { id: crypto.randomUUID(), sender: 'visitor', author_name: null, body: body.trim(), created_at: new Date().toISOString() }
    demoStore.messages.set(c.id, [...(demoStore.messages.get(c.id) ?? []), m])
    Object.assign(c, { last_message: m.body, last_sender: 'visitor', last_message_at: m.created_at, team_unread: c.team_unread + 1, status: 'open' })
    return m
  }
  const { data, error } = await supabase.rpc('chat_send', { p_slug: slug, p_visitor_id: visitorId, p_body: body, p_name: who.name || null, p_email: who.email || null })
  fail(error)
  return data as ChatMessage
}
