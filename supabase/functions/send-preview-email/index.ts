// Sends (or resends) one preview email through Resend.
// Reads the email row with the caller's own session, so row level security
// decides who may send. Only workspaces we approved may send (can_send_email),
// at most 30 emails an hour and 200 a day per workspace. The link is built here
// from the preview's own share name, never taken from the browser.
// Without RESEND_API_KEY, or for a workspace not approved, it answers
// { configured: false } and the app falls back to the user's own mail app.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const auth = req.headers.get('Authorization')
  if (!auth) return json({ error: 'Sign in first' }, 401)

  let body: { emailId?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const { emailId } = body
  if (!emailId || !/^[0-9a-f-]{36}$/i.test(emailId)) return json({ error: 'Missing email' }, 400)

  const key = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('EMAIL_FROM')
  if (!key || !from) return json({ configured: false })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  })
  const { data: email, error } = await db.from('preview_emails').select('*').eq('id', emailId).maybeSingle()
  if (error || !email) return json({ error: 'Email not found' }, 404)

  const { data: allowed } = await db.rpc('can_send_email', { p_workspace_id: email.workspace_id })
  if (allowed !== true) return json({ configured: false, reason: 'not_enabled' })

  const { data: preview } = await db.from('previews').select('share_slug, status').eq('id', email.preview_id).maybeSingle()
  if (!preview?.share_slug || preview.status !== 'published') return json({ error: 'Publish the preview first' }, 400)
  const base = (Deno.env.get('APP_URL') || 'https://proposal.newwebsitepreview.com').replace(/\/+$/, '')
  // The direct form opens the app at once. The short form (/name) loads through a 404 page first.
  const link = `${base}/#/p/${preview.share_slug}`

  // Sales emails must carry the sender's postal address and a way to opt out.
  const { data: ws } = await db.from('workspaces').select('mailing_address').eq('id', email.workspace_id).maybeSingle()
  const address = String(ws?.mailing_address ?? '').trim()
  if (!address) return json({ configured: true, sent: false, error: 'Add your business mailing address in Settings first. Sales emails must include it.' })

  const hourAgo = new Date(Date.now() - 3600_000).toISOString()
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString()
  const sent = (since: string) =>
    db.from('preview_emails').select('id', { count: 'exact', head: true }).eq('workspace_id', email.workspace_id).eq('status', 'sent').gte('last_sent_at', since)
  const [{ count: hour }, { count: day }] = await Promise.all([sent(hourAgo), sent(dayAgo)])
  if ((hour ?? 0) >= 30 || (day ?? 0) >= 200) return json({ configured: true, sent: false, error: 'Sending limit reached. Try again in an hour, or send the link from your own email.' })

  const { data: user } = await db.auth.getUser()
  const replyTo = user.user?.email

  const paragraphs = String(email.message || '')
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('')
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#202124;max-width:560px">
${paragraphs}
<p style="margin:22px 0"><a href="${esc(link)}" style="background:#1A73E8;color:#fff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:bold;display:inline-block">View your website preview</a></p>
<p style="margin:0;font-size:12px;color:#5F6368">Or open this link: <a href="${esc(link)}">${esc(link)}</a></p>
<p style="margin:28px 0 0;padding-top:12px;border-top:1px solid #E8EAED;font-size:12px;line-height:1.5;color:#5F6368">${esc(address).replace(/\n/g, '<br>')}<br>Not interested? Reply STOP and we won't email you again.</p>
</div>`
  const footer = `${address}\nNot interested? Reply STOP and we won't email you again.`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email.to_email],
      subject: email.subject,
      html,
      text: `${email.message}\n\nView your website preview: ${link}\n\n--\n${footer}`,
      ...(replyTo ? { reply_to: replyTo, headers: { 'List-Unsubscribe': `<mailto:${replyTo}?subject=STOP>` } } : {}),
    }),
  })

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300)
    await db.from('preview_emails').update({ status: 'failed', error: detail }).eq('id', emailId)
    return json({ configured: true, sent: false, error: 'The email service refused the message' })
  }

  await db
    .from('preview_emails')
    .update({ status: 'sent', error: null, send_count: (email.send_count ?? 0) + 1, last_sent_at: new Date().toISOString() })
    .eq('id', emailId)
  return json({ configured: true, sent: true })
})
