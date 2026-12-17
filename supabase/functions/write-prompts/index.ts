// write-prompts: writes the A, B and C website prompts for one brand.
// Four layers, top to bottom: the platform foundation prompt, an industry style
// guide, the agency's own prompt guide, and a read of the business's current site.
// The caller must be signed in and belong to the brand's agency. The agency needs
// the Prompt Studio plan, unless the caller is a platform admin.
// Returns { runId } right away; the run finishes in the background and the app
// watches public.prompt_runs and public.brand_prompts for the result.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function isPrivateHost(host: string) {
  const h = host.toLowerCase()
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/)
  if (!m) return h.includes(':')
  const [a, b] = [Number(m[1]), Number(m[2])]
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

function textOf(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<(h[1-6])[^>]*>/gi, '\n## ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
}

async function fetchPage(url: string): Promise<string | null> {
  try {
    const u = new URL(url)
    if (!/^https?:$/.test(u.protocol) || isPrivateHost(u.hostname)) return null
    const res = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; NewWebsitePreview/1.0)' } })
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) return null
    return (await res.text()).slice(0, 600_000)
  } catch {
    return null
  }
}

/** Reads the home page and up to three useful inner pages. */
async function readSite(raw: string): Promise<string> {
  const start = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`
  const home = await fetchPage(start)
  if (!home) return ''
  const base = new URL(start)
  const title = home.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? ''
  const desc = home.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)/i)?.[1] ?? ''
  const links = [...home.matchAll(/<a[^>]+href=["']([^"'#]+)["']/gi)].map((m) => m[1])
  const wanted = ['about', 'service', 'contact', 'menu', 'pricing', 'team']
  const inner: string[] = []
  for (const l of links) {
    try {
      const u = new URL(l, base)
      if (u.hostname !== base.hostname) continue
      if (!wanted.some((w) => u.pathname.toLowerCase().includes(w))) continue
      if (!inner.includes(u.href)) inner.push(u.href)
    } catch {
      /* skip */
    }
    if (inner.length >= 3) break
  }
  const pages = await Promise.all(inner.map(fetchPage))
  let out = `Title: ${title}\nDescription: ${desc}\n\n# Home page\n${textOf(home).slice(0, 12000)}`
  inner.forEach((u, i) => {
    if (pages[i]) out += `\n\n# ${new URL(u).pathname}\n${textOf(pages[i]!).slice(0, 6000)}`
  })
  return out.slice(0, 30000)
}

const schema = {
  type: 'object',
  additionalProperties: false,
  required: ['brief', 'prompts'],
  properties: {
    brief: { type: 'string', description: 'One-page brand brief: services, tone, contact details, proof points and photos worth reusing.' },
    prompts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['variant', 'title', 'body'],
        properties: {
          variant: { type: 'string', enum: ['A', 'B', 'C'] },
          title: { type: 'string', description: 'Three to six words naming the creative direction.' },
          body: { type: 'string', description: 'The full prompt, ready to paste into the website builder.' },
        },
      },
    },
  },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth) return json({ error: 'Sign in first' }, 401)

  let input: { brandId?: string; styleGuideId?: string | null; websiteUrl?: string | null; notes?: string | null; imagePaths?: string[] }
  try {
    input = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (!input.brandId || !/^[0-9a-f-]{36}$/i.test(input.brandId)) return json({ error: 'Pick a business first' }, 400)

  // The caller's own client: RLS decides whether they can see this brand.
  const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
  const { data: me } = await asUser.auth.getUser()
  if (!me?.user) return json({ error: 'Sign in first' }, 401)
  const { data: brand } = await asUser.from('brands').select('id, workspace_id, name, website_url, city, state, notes').eq('id', input.brandId).maybeSingle()
  if (!brand) return json({ error: 'Business not found' }, 404)
  const { data: isAdmin } = await asUser.rpc('am_platform_admin')

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: ws } = await db.from('workspaces').select('id, name, plan, billing_status, prompt_guide, prompt_limit_month').eq('id', brand.workspace_id).single()
  if (!ws) return json({ error: 'Agency not found' }, 404)
  if (ws.plan !== 'prompt_studio' && !isAdmin) return json({ error: 'Prompts are part of the Prompt Studio plan. Our team builds the site for you instead.' }, 403)
  if (ws.billing_status !== 'paid' && !isAdmin) return json({ error: 'Your account is not active yet. Reach out to us to turn on prompts.' }, 402)

  const key = Deno.env.get('ANTHROPIC_API_KEY')
  if (!key) return json({ error: 'The prompt writer is not set up yet. An admin needs to add ANTHROPIC_API_KEY in Supabase.', setup: true }, 503)

  // Spending guardrails. Failed runs do not count.
  const monthStart = new Date()
  monthStart.setUTCDate(1)
  monthStart.setUTCHours(0, 0, 0, 0)
  const dayAgo = new Date(Date.now() - 86400_000).toISOString()
  const [{ count: monthCount }, { count: dayCount }, { data: limits }] = await Promise.all([
    db.from('prompt_runs').select('id', { count: 'exact', head: true }).eq('workspace_id', ws.id).neq('status', 'failed').gte('created_at', monthStart.toISOString()),
    db.from('prompt_runs').select('id', { count: 'exact', head: true }).neq('status', 'failed').gte('created_at', dayAgo),
    db.from('platform_limits').select('prompt_runs_per_day').maybeSingle(),
  ])
  if (!isAdmin && (monthCount ?? 0) >= (ws.prompt_limit_month ?? 100)) return json({ error: `Your agency used all ${ws.prompt_limit_month} prompt runs for this month. Ask us to raise the limit.` }, 429)
  if ((dayCount ?? 0) >= (limits?.prompt_runs_per_day ?? 200)) return json({ error: 'The prompt writer hit its daily limit. Try again tomorrow.' }, 429)

  // A simple brake: at most 20 runs per agency per hour.
  const hourAgo = new Date(Date.now() - 3600_000).toISOString()
  const { count } = await db.from('prompt_runs').select('id', { count: 'exact', head: true }).eq('workspace_id', ws.id).gte('created_at', hourAgo)
  if ((count ?? 0) >= 20) return json({ error: 'Too many prompt runs this hour. Try again soon.' }, 429)

  const siteUrl = (input.websiteUrl ?? brand.website_url ?? '').trim() || null
  const notes = (input.notes ?? '').slice(0, 4000)
  // Reference images must sit in this agency's own folder for this brand.
  const prefix = `${ws.id}/${brand.id}/`
  const imagePaths = (Array.isArray(input.imagePaths) ? input.imagePaths : []).filter((p) => typeof p === 'string' && p.startsWith(prefix) && !p.includes('..')).slice(0, 3)
  const { data: run, error: runErr } = await db
    .from('prompt_runs')
    .insert({ workspace_id: ws.id, brand_id: brand.id, style_guide_id: input.styleGuideId || null, site_url: siteUrl, notes, image_paths: imagePaths, created_by: me.user.id })
    .select('id')
    .single()
  if (runErr || !run) return json({ error: 'Could not start the run' }, 500)

  const work = async () => {
    try {
      const [{ data: foundation }, { data: style }, site] = await Promise.all([
        db.from('prompt_foundation').select('body').order('created_at', { ascending: false }).limit(1).maybeSingle(),
        input.styleGuideId ? db.from('style_guides').select('id, industry, name, body').eq('id', input.styleGuideId).maybeSingle() : Promise.resolve({ data: null }),
        siteUrl ? readSite(siteUrl) : Promise.resolve(''),
      ])
      // This agency's own saved examples for this style, newest first. Never another agency's.
      const { data: refs } = input.styleGuideId
        ? await db.from('brand_prompts').select('title, body').eq('workspace_id', ws.id).eq('is_reference', true).eq('style_guide_id', input.styleGuideId).order('created_at', { ascending: false }).limit(2)
        : { data: [] as Array<{ title: string; body: string }> }
      const images: Array<{ type: 'image'; source: { type: 'base64'; media_type: string; data: string } }> = []
      for (const path of imagePaths) {
        const { data: file } = await db.storage.from('prompt-images').download(path)
        if (!file || file.size > 4_000_000) continue
        const type = file.type || 'image/jpeg'
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(type)) continue
        const bytes = new Uint8Array(await file.arrayBuffer())
        let bin = ''
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
        images.push({ type: 'image', source: { type: 'base64', media_type: type, data: btoa(bin) } })
      }
      const place = [brand.city, brand.state].filter(Boolean).join(', ')
      const system = [
        '# Layer 1: Foundation prompt (most important. Follow it over every layer below.)',
        foundation?.body ?? 'Write a complete, modern, mobile-first website prompt for this local business.',
        '# Layer 2: Industry style guide',
        style ? `${style.industry}, ${style.name}\n${style.body}` : 'None picked. Choose a fitting style from what the business sells.',
        '# Layer 3: The agency guide (adds to or overrides the style guide, never the foundation)',
        ws.prompt_guide?.trim() || 'None.',
        '# Your task',
        'First condense the business into a one-page brief. Then write three prompts that differ on purpose. A stays close to the style guide. B pushes it further. C tries a bolder creative direction. Each prompt stands alone and is ready to paste.',
      ].join('\n\n')
      const user = [
        `Business: ${brand.name}${place ? `, ${place}` : ''}`,
        siteUrl ? `Current website: ${siteUrl}` : 'The business has no website we could read.',
        brand.notes ? `Agency notes on the business: ${brand.notes}` : '',
        notes ? `Extra direction for this run: ${notes}` : '',
        site ? `# Layer 4: Text read from the current website\n${site}` : '',
        refs?.length ? `# Examples the agency liked for this style. Match their quality, not their words.\n${refs.map((r) => `## ${r.title}\n${r.body}`).join('\n\n')}` : '',
        images.length ? `The ${images.length} attached image(s) are references for the look the agency wants. Describe the style they show inside the prompts.` : '',
      ]
        .filter(Boolean)
        .join('\n\n')

      const client = new Anthropic({ apiKey: key })
      const stream = client.beta.messages.stream({
        model: 'claude-opus-5-5',
        max_tokens: 32000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
        system,
        messages: [{ role: 'user', content: images.length ? [...images, { type: 'text', text: user }] : user }],
      } as never)
      const msg = await stream.finalMessage()
      if (msg.stop_reason === 'refusal') throw new Error('The writer declined this request.')
      const text = msg.content.map((b: { type: string; text?: string }) => (b.type === 'text' ? b.text ?? '' : '')).join('')
      const out = JSON.parse(text) as { brief: string; prompts: Array<{ variant: 'A' | 'B' | 'C'; title: string; body: string }> }
      const rows = out.prompts
        .filter((p) => ['A', 'B', 'C'].includes(p.variant) && p.body.trim())
        .slice(0, 3)
        .map((p) => ({ workspace_id: ws.id, brand_id: brand.id, run_id: run.id, variant: p.variant, title: p.title.slice(0, 120), body: p.body, style_guide_id: input.styleGuideId || null, site_url: siteUrl, brief: out.brief, created_by: me.user!.id }))
      if (!rows.length) throw new Error('No prompts came back.')
      const { error } = await db.from('brand_prompts').insert(rows)
      if (error) throw new Error('Could not save the prompts.')
      await db.from('prompt_runs').update({ status: 'done', finished_at: new Date().toISOString() }).eq('id', run.id)
    } catch (e) {
      const message = e instanceof Anthropic.AuthenticationError ? 'The Anthropic API key was rejected.' : e instanceof Anthropic.RateLimitError ? 'The prompt writer is busy. Try again in a minute.' : e instanceof Error ? e.message : 'Something went wrong.'
      await db.from('prompt_runs').update({ status: 'failed', error: message.slice(0, 500), finished_at: new Date().toISOString() }).eq('id', run.id)
    }
  }
  // Keep working after the response goes back.
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime
  if (rt?.waitUntil) rt.waitUntil(work())
  else await work()
  return json({ runId: run.id })
})
