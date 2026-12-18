// Emails the agency when a customer does something on a preview link.
// Called by a database trigger on every new preview_responses row, with only
// the row id. Public on purpose (no JWT), so it trusts nothing from the request:
// it reads the row with the service role, claims it once (notified_at), and the
// email always goes to the workspace owner, never to an address from the request.
//
// What alerts:
// - The first time each visitor opens a link.
// - Comments, feedback, screenshots, form entries, chat, quotes and package picks,
//   at most once per visitor and kind every 10 minutes.
// - Approvals and change requests, every time.
// Never: prizes, design picks, the agency's own actions.
// At most 60 alert emails per workspace a day.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const ALWAYS = new Set(['approval', 'changes'])
const THROTTLED = new Set(['comment', 'feedback', 'screenshot', 'form', 'chat', 'quote', 'package'])
const DAILY_CAP = 60

type Row = {
  id: string
  workspace_id: string
  preview_id: string
  kind: string
  component_name: string | null
  visitor_id: string | null
  visitor_name: string | null
  visitor_email: string | null
  data: Record<string, unknown> | null
  from_team: boolean
  created_at: string
}

function headline(r: Row, business: string): { subject: string; line: string } {
  const who = r.visitor_name || r.visitor_email || 'Someone'
  const d = r.data ?? {}
  switch (r.kind) {
    case 'view': return { subject: `${business} opened their website preview`, line: `${who} opened the ${business} preview${d.device ? ` on ${d.device}` : ''}.` }
    case 'approval': return { subject: `${business} approved the website`, line: `${who} approved the ${business} website.` }
    case 'changes': return { subject: `${business} asked for changes`, line: `${who} asked for changes on the ${business} website.` }
    case 'comment':
    case 'feedback':
    case 'screenshot': return { subject: `New comment from ${business}`, line: `${who} left a comment on the ${business} preview.` }
    case 'form': return { subject: `${business} filled in ${r.component_name ?? 'a form'}`, line: `${who} filled in ${r.component_name ?? 'a form'} on the ${business} preview.` }
    case 'chat': return { subject: `Chat message from ${business}`, line: `${who} sent a chat message on the ${business} preview.` }
    case 'quote': return { subject: `${business} built a quote${d.total ? ` for ${d.total}` : ''}`, line: `${who} built a quote${d.total ? ` for ${d.total}` : ''}${d.items ? `: ${d.items}` : ''}.` }
    case 'package': return { subject: `${business} picked ${d.choice ?? 'a package'}`, line: `${who} picked ${d.choice ?? 'a package'} on the ${business} preview.` }
    default: return { subject: `New activity from ${business}`, line: `${who} did something on the ${business} preview.` }
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  let id: string | undefined
  try {
    id = (await req.json())?.id
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Missing id' }, 400)

  const key = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('EMAIL_FROM')
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

  // Claim the row once. A repeat call finds it already claimed and stops.
  const { data: claimed } = await db
    .from('preview_responses')
    .update({ notified_at: new Date().toISOString() })
    .eq('id', id)
    .is('notified_at', null)
    .select('id, workspace_id, preview_id, kind, component_name, visitor_id, visitor_name, visitor_email, data, from_team, created_at')
    .maybeSingle()
  const r = claimed as Row | null
  if (!r || r.from_team) return json({ sent: false, reason: 'skip' })
  if (!ALWAYS.has(r.kind) && !THROTTLED.has(r.kind) && r.kind !== 'view') return json({ sent: false, reason: 'quiet kind' })
  if (!key || !from) return json({ sent: false, reason: 'email not configured' })

  // First view per visitor only.
  if (r.kind === 'view') {
    if (!r.visitor_id) return json({ sent: false, reason: 'no visitor' })
    const { count } = await db
      .from('preview_responses')
      .select('id', { count: 'exact', head: true })
      .eq('preview_id', r.preview_id)
      .eq('visitor_id', r.visitor_id)
      .eq('kind', 'view')
      .neq('id', r.id)
      .lt('created_at', r.created_at)
    if ((count ?? 0) > 0) return json({ sent: false, reason: 'returning visitor' })
  }

  if (THROTTLED.has(r.kind)) {
    const since = new Date(Date.now() - 10 * 60_000).toISOString()
    let q = db.from('activity_alerts').select('id', { count: 'exact', head: true }).eq('preview_id', r.preview_id).eq('kind', r.kind).gte('sent_at', since)
    q = r.visitor_id ? q.eq('visitor_id', r.visitor_id) : q.is('visitor_id', null)
    const { count } = await q
    if ((count ?? 0) > 0) return json({ sent: false, reason: 'throttled' })
  }

  const dayAgo = new Date(Date.now() - 86_400_000).toISOString()
  const { count: today } = await db.from('activity_alerts').select('id', { count: 'exact', head: true }).eq('workspace_id', r.workspace_id).gte('sent_at', dayAgo)
  if ((today ?? 0) >= DAILY_CAP) return json({ sent: false, reason: 'daily cap' })

  const { data: ws } = await db.from('workspaces').select('owner_id, activity_alerts').eq('id', r.workspace_id).maybeSingle()
  if (!ws || ws.activity_alerts === false) return json({ sent: false, reason: 'alerts off' })
  const { data: owner } = await db.auth.admin.getUserById(ws.owner_id)
  const to = owner?.user?.email
  if (!to) return json({ sent: false, reason: 'no owner email' })

  const { data: pv } = await db.from('previews').select('id, project_id, projects(name, brands(name))').eq('id', r.preview_id).maybeSingle()
  // deno-lint-ignore no-explicit-any
  const proj = (pv as any)?.projects
  const business: string = proj?.brands?.name || proj?.name || 'A customer'

  const appBase = (Deno.env.get('APP_URL') || 'https://proposal.newwebsitepreview.com').replace(/\/+$/, '')
  const manage = `${appBase}/#/previews/${r.preview_id}`
  const { subject, line } = headline(r, business)
  const d = r.data ?? {}
  const message = typeof d.message === 'string' ? d.message.slice(0, 600) : ''
  const hasVoice = typeof d.audio === 'string'
  const hasImages = Array.isArray(d.images) && d.images.length > 0
  const contact = r.visitor_email ? `Their email: ${r.visitor_email}` : ''
  const extras = [hasVoice ? 'Includes a voice note.' : '', hasImages ? 'Includes screenshots.' : ''].filter(Boolean).join(' ')

  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#202124;max-width:560px">
<p style="margin:0 0 14px">${esc(line)}</p>
${message ? `<p style="margin:0 0 14px;padding:10px 14px;background:#F1F3F4;border-radius:8px;white-space:pre-wrap">${esc(message)}</p>` : ''}
${extras ? `<p style="margin:0 0 14px;color:#5F6368">${esc(extras)}</p>` : ''}
${contact ? `<p style="margin:0 0 14px">${esc(contact)}</p>` : ''}
<p style="margin:22px 0"><a href="${esc(manage)}" style="background:#1A73E8;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">Open in New Website Preview</a></p>
<p style="margin:0;font-size:12px;color:#5F6368">You get this because activity alerts are on for your agency.</p>
</div>`
  const text = [line, message, extras, contact, `Open: ${manage}`].filter(Boolean).join('\n\n')

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, text, ...(r.visitor_email ? { reply_to: r.visitor_email } : {}) }),
  })
  if (!res.ok) return json({ sent: false, reason: 'email service refused' })

  await db.from('activity_alerts').insert({ workspace_id: r.workspace_id, preview_id: r.preview_id, visitor_id: r.visitor_id, kind: r.kind })
  return json({ sent: true })
})
