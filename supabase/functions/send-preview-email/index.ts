// Sends (or resends) one preview email through Resend.
// Reads the email row with the caller's own session, so row level security
// decides who may send. Without RESEND_API_KEY it answers { configured: false }
// and the app falls back to the user's own mail app.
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

  let body: { emailId?: string; link?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const { emailId, link } = body
  if (!emailId || !link || !/^https:\/\/[a-z0-9.-]+(\/[^\s#?]*)?(#\/p)?\/[a-z0-9-]{8,60}$/i.test(link) || link.length > 500) return json({ error: 'Missing email or link' }, 400)

  const key = Deno.env.get('RESEND_API_KEY')
  const from = Deno.env.get('EMAIL_FROM')
  if (!key || !from) return json({ configured: false })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  })
  const { data: email, error } = await db.from('preview_emails').select('*').eq('id', emailId).maybeSingle()
  if (error || !email) return json({ error: 'Email not found' }, 404)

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
</div>`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email.to_email],
      subject: email.subject,
      html,
      text: `${email.message}\n\nView your website preview: ${link}`,
      ...(replyTo ? { reply_to: replyTo } : {}),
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
