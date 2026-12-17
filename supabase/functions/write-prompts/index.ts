// write-prompts: writes the A, B and C website prompts for one brand.
// Four layers, top to bottom: the platform foundation prompt, an industry style
// guide, the agency's own prompt guide, and a read of the business's current site.
// The caller must be signed in and belong to the brand's agency. The agency needs
// the Prompt Studio plan, unless the caller is a platform admin.
// Returns { runId } right away. In the background it writes a brief and three directions,
// then fans out one call per prompt part (more parts for longer tiers), each in its own
// function run so no single run hits the time limit. The last part joins the prompts.
import Anthropic from 'npm:@anthropic-ai/sdk'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-internal-key',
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


type Tier = 'standard' | 'advanced' | 'premium'
type Variant = 'A' | 'B' | 'C'

// What each tier writes. Each entry is one part of every prompt, written in parallel.
const TIERS: Record<Tier, { units: number; maxTokens: number; parts: Array<{ title: string; chars: number; covers: string }> }> = {
  standard: {
    units: 1,
    maxTokens: 16000,
    parts: [{ title: 'Full prompt', chars: 8000, covers: 'The whole website: design system (colors, fonts, spacing, photo style), site map, the home page section by section with real headlines and calls to action, and a short brief for each inner page.' }],
  },
  advanced: {
    units: 2,
    maxTokens: 16000,
    parts: [
      { title: 'Design and home page', chars: 10000, covers: 'Design system in detail, site map, navigation, and the home page section by section with full written copy.' },
      { title: 'Inner pages, SEO and FAQs', chars: 10000, covers: 'Every inner page with full written copy, an SEO title and meta description for every page, and 6 to 10 FAQs with answers.' },
    ],
  },
  premium: {
    units: 5,
    maxTokens: 20000,
    parts: [
      { title: 'Design rules and home page', chars: 12500, covers: 'Detailed design rules (type scale, color roles, spacing, buttons, cards, motion, photo direction, mobile behavior), site map, navigation and the home page section by section with full copy.' },
      { title: 'Service pages', chars: 12500, covers: 'A dedicated page for every service with full copy: who it is for, what is included, process, proof, FAQs and a call to action.' },
      { title: 'About, reviews, contact and location pages', chars: 12500, covers: 'About, reviews, contact and booking pages with full copy, plus location pages for the city and nearby areas they serve.' },
      { title: 'SEO, schema and quality rules', chars: 12500, covers: 'SEO title and meta description for every page, JSON-LD schema (LocalBusiness and the right subtype, Service, FAQPage), internal linking plan, accessibility rules, performance rules and a launch checklist.' },
    ],
  },
}

const briefSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['brief', 'directions'],
  properties: {
    brief: { type: 'string', description: 'One-page brand brief: services, priorities, tone, contact details, proof points and photos worth reusing. Leave a [slot] for anything not found.' },
    directions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['variant', 'title', 'direction'],
        properties: {
          variant: { type: 'string', enum: ['A', 'B', 'C'] },
          title: { type: 'string', description: 'Three to six words naming the creative direction.' },
          direction: { type: 'string', description: 'One paragraph: the look, mood, main call to action and what makes this direction different.' },
        },
      },
    },
  },
}

const textOfMessage = (msg: { content: Array<{ type: string; text?: string }> }) => msg.content.map((b) => (b.type === 'text' ? b.text ?? '' : '')).join('')

function client(key: string) {
  return new Anthropic({ apiKey: key })
}

// deno-lint-ignore no-explicit-any
async function ask(key: string, params: Record<string, any>) {
  const stream = client(key).beta.messages.stream({
    model: 'claude-opus-5-5',
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    ...params,
  } as never)
  const msg = await stream.finalMessage()
  if (msg.stop_reason === 'refusal') throw new Error('The writer declined this request.')
  return msg
}

function errText(e: unknown) {
  return e instanceof Anthropic.AuthenticationError ? 'The Anthropic API key was rejected.' : e instanceof Anthropic.RateLimitError ? 'The prompt writer is busy. Try again in a minute.' : e instanceof Error ? e.message : 'Something went wrong.'
}

// deno-lint-ignore no-explicit-any
function background(p: Promise<any>) {
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime
  if (rt?.waitUntil) rt.waitUntil(p)
  return rt?.waitUntil ? Promise.resolve() : p
}

type PartJob = { kind: 'part'; runId: string; variant: Variant; part: number }

/** Writes one part of one prompt. When it is the last part, joins every prompt and finishes the run. */
async function writePart(job: PartJob, key: string) {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: run } = await db.from('prompt_runs').select('*').eq('id', job.runId).single()
  if (!run || run.status !== 'running') return
  const { data: planRow } = await db.from('prompt_run_plans').select('plan').eq('run_id', job.runId).single()
  const ctx = JSON.parse(planRow?.plan ?? '{}') as { system: string; brief: string; directions: Array<{ variant: Variant; title: string; direction: string }>; refs: string }
  const tier = TIERS[(run.tier as Tier) ?? 'standard']
  const spec = tier.parts[job.part]
  const dir = ctx.directions.find((d) => d.variant === job.variant)
  try {
    const others = tier.parts.filter((_, i) => i !== job.part).map((p) => `- ${p.title}: ${p.covers}`).join('\n')
    const user = [
      `# Brand brief\n${ctx.brief}`,
      `# Direction ${job.variant}: ${dir?.title}\n${dir?.direction}`,
      ctx.refs,
      tier.parts.length > 1
        ? `# Your job\nWrite part ${job.part + 1} of ${tier.parts.length} of prompt ${job.variant}: "${spec.title}". Cover: ${spec.covers}\nOther parts are written separately, so do not cover them:\n${others}\n${job.part === 0 ? 'Start with one short paragraph that tells the builder what the whole site is and its creative direction.' : `Start with the heading "${spec.title.toUpperCase()}". No introduction.`}`
        : `# Your job\nWrite prompt ${job.variant}. Cover: ${spec.covers}`,
      `Aim for about ${spec.chars.toLocaleString()} characters. Plain text with simple headings, ready to paste into the website builder. Output only the prompt text.`,
    ]
      .filter(Boolean)
      .join('\n\n')
    const msg = await ask(key, { max_tokens: tier.maxTokens, output_config: { effort: 'medium' }, system: ctx.system, messages: [{ role: 'user', content: user }] })
    const text = textOfMessage(msg).trim()
    if (!text) throw new Error('A prompt part came back empty.')
    const { data: done, error } = await db.rpc('save_prompt_part', { p_run: job.runId, p_variant: job.variant, p_part: job.part, p_body: text, p_in: msg.usage?.input_tokens ?? 0, p_out: msg.usage?.output_tokens ?? 0 })
    if (error) throw new Error('Could not save a prompt part.')
    if ((done ?? 0) < run.parts_expected) return
    // Last part in: join each prompt in order and save A, B and C.
    const { data: parts } = await db.from('prompt_run_parts').select('variant, part, body').eq('run_id', job.runId).order('part')
    const rows = ctx.directions.map((d) => ({
      workspace_id: run.workspace_id, brand_id: run.brand_id, run_id: run.id, variant: d.variant, title: d.title.slice(0, 120),
      body: (parts ?? []).filter((p) => p.variant === d.variant).map((p) => p.body).join('\n\n'),
      style_guide_id: run.style_guide_id, site_url: run.site_url, brief: ctx.brief, created_by: run.created_by,
    }))
    const { error: e2 } = await db.from('brand_prompts').insert(rows)
    if (e2) throw new Error('Could not save the prompts.')
    await db.from('prompt_runs').update({ status: 'done', model: msg.model, finished_at: new Date().toISOString() }).eq('id', run.id).eq('status', 'running')
  } catch (e) {
    await db.from('prompt_runs').update({ status: 'failed', error: errText(e).slice(0, 500), finished_at: new Date().toISOString() }).eq('id', job.runId).eq('status', 'running')
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const auth = req.headers.get('Authorization')
  if (!auth) return json({ error: 'Sign in first' }, 401)
  const key = Deno.env.get('ANTHROPIC_API_KEY')

  let input: { kind?: string; brandId?: string; styleGuideId?: string | null; websiteUrl?: string | null; notes?: string | null; imagePaths?: string[]; tier?: string } & Partial<PartJob>
  try {
    input = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }

  // Internal fan-out call from this same function.
  if (input.kind === 'part') {
    if (req.headers.get('x-internal-key') !== Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || !key) return json({ error: 'Not allowed' }, 403)
    await background(writePart(input as PartJob, key))
    return json({ ok: true })
  }

  if (!input.brandId || !/^[0-9a-f-]{36}$/i.test(input.brandId)) return json({ error: 'Pick a business first' }, 400)
  const tierName: Tier = input.tier === 'advanced' || input.tier === 'premium' ? input.tier : 'standard'
  const tier = TIERS[tierName]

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
  if (!key) return json({ error: 'The prompt writer is not set up yet. An admin needs to add ANTHROPIC_API_KEY in Supabase.', setup: true }, 503)

  // Spending guardrails. Longer tiers count as more runs. Failed runs do not count.
  const monthStart = new Date()
  monthStart.setUTCDate(1)
  monthStart.setUTCHours(0, 0, 0, 0)
  const dayAgo = new Date(Date.now() - 86400_000).toISOString()
  const hourAgo = new Date(Date.now() - 3600_000).toISOString()
  const [{ data: monthRuns }, { data: dayRuns }, { data: limits }, { count: hourCount }] = await Promise.all([
    db.from('prompt_runs').select('units').eq('workspace_id', ws.id).neq('status', 'failed').gte('created_at', monthStart.toISOString()),
    db.from('prompt_runs').select('units').neq('status', 'failed').gte('created_at', dayAgo),
    db.from('platform_limits').select('prompt_runs_per_day').maybeSingle(),
    db.from('prompt_runs').select('id', { count: 'exact', head: true }).eq('workspace_id', ws.id).gte('created_at', hourAgo),
  ])
  const sum = (rows: Array<{ units: number }> | null) => (rows ?? []).reduce((n, r) => n + (r.units ?? 1), 0)
  const limit = ws.prompt_limit_month ?? 100
  if (!isAdmin && sum(monthRuns) + tier.units > limit) return json({ error: `This would go past your agency's ${limit} prompt runs for this month. ${tierName === 'standard' ? 'Ask us to raise the limit.' : 'Try Standard, or ask us to raise the limit.'}` }, 429)
  if (sum(dayRuns) + tier.units > (limits?.prompt_runs_per_day ?? 200)) return json({ error: 'The prompt writer hit its daily limit. Try again tomorrow.' }, 429)
  if ((hourCount ?? 0) >= 20) return json({ error: 'Too many prompt runs this hour. Try again soon.' }, 429)

  const siteUrl = (input.websiteUrl ?? brand.website_url ?? '').trim() || null
  const notes = (input.notes ?? '').slice(0, 4000)
  // Reference images must sit in this agency's own folder for this brand.
  const prefix = `${ws.id}/${brand.id}/`
  const imagePaths = (Array.isArray(input.imagePaths) ? input.imagePaths : []).filter((p) => typeof p === 'string' && p.startsWith(prefix) && !p.includes('..')).slice(0, 3)
  const { data: run, error: runErr } = await db
    .from('prompt_runs')
    .insert({ workspace_id: ws.id, brand_id: brand.id, style_guide_id: input.styleGuideId || null, site_url: siteUrl, notes, image_paths: imagePaths, created_by: me.user.id, tier: tierName, units: tier.units, parts_expected: tier.parts.length * 3 })
    .select('id')
    .single()
  if (runErr || !run) return json({ error: 'Could not start the run' }, 500)

  const plan = async () => {
    try {
      const [{ data: foundation }, { data: style }, site] = await Promise.all([
        db.from('prompt_foundation').select('body').order('created_at', { ascending: false }).limit(1).maybeSingle(),
        input.styleGuideId ? db.from('style_guides').select('id, industry, name, body').eq('id', input.styleGuideId).maybeSingle() : Promise.resolve({ data: null }),
        siteUrl ? readSite(siteUrl) : Promise.resolve(''),
      ])
      // This agency's own saved examples for this style, newest first. Never another agency's.
      const { data: refRows } = input.styleGuideId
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
        '# Rules',
        'Never invent reviews, awards, prices, phone numbers or addresses. Leave a [slot] for anything you do not know.',
      ].join('\n\n')
      const facts = [
        `Business: ${brand.name}${place ? `, ${place}` : ''}`,
        siteUrl ? `Current website: ${siteUrl}` : 'The business has no website we could read.',
        brand.notes ? `Agency notes on the business: ${brand.notes}` : '',
        notes ? `Extra direction for this run: ${notes}` : '',
        site ? `# Layer 4: Text read from the current website\n${site}` : '',
        images.length ? `The ${images.length} attached image(s) are references for the look the agency wants. Describe that look in the brief and use it in the directions.` : '',
        '# Your job\nCondense the business into a one-page brief. Then set three creative directions that differ on purpose. A stays close to the style guide. B pushes it further. C tries a bolder creative direction.',
      ]
        .filter(Boolean)
        .join('\n\n')
      const msg = await ask(key, {
        max_tokens: 12000,
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: briefSchema } },
        system,
        messages: [{ role: 'user', content: images.length ? [...images, { type: 'text', text: facts }] : facts }],
      })
      const out = JSON.parse(textOfMessage(msg)) as { brief: string; directions: Array<{ variant: Variant; title: string; direction: string }> }
      const directions = (['A', 'B', 'C'] as Variant[]).map((v, i) => out.directions.find((d) => d.variant === v) ?? out.directions[i]).filter(Boolean).map((d, i) => ({ ...d, variant: (['A', 'B', 'C'] as Variant[])[i] }))
      if (directions.length < 3) throw new Error('The writer did not set three directions.')
      const refs = refRows?.length ? `# Examples the agency liked for this style. Match their quality, not their words.\n${refRows.map((r) => `## ${r.title}\n${r.body.slice(0, 6000)}`).join('\n\n')}` : ''
      await db.rpc('add_run_tokens', { p_run: run.id, p_in: msg.usage?.input_tokens ?? 0, p_out: msg.usage?.output_tokens ?? 0 })
      await db.from('prompt_run_plans').insert({ run_id: run.id, plan: JSON.stringify({ system, brief: out.brief, directions, refs }) })
      // Fan out: one function run per part, all at once.
      const url = `${Deno.env.get('SUPABASE_URL')}/functions/v1/write-prompts`
      const jobs: PartJob[] = directions.flatMap((d) => tier.parts.map((_, part) => ({ kind: 'part' as const, runId: run.id, variant: d.variant, part })))
      const sent = await Promise.all(
        jobs.map((job) =>
          fetch(url, { method: 'POST', headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')!, 'x-internal-key': Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, 'Content-Type': 'application/json' }, body: JSON.stringify(job) })
            .then((r) => r.ok)
            .catch(() => false),
        ),
      )
      if (sent.some((ok) => !ok)) throw new Error('Could not start every part of the prompts.')
    } catch (e) {
      await db.from('prompt_runs').update({ status: 'failed', error: errText(e).slice(0, 500), finished_at: new Date().toISOString() }).eq('id', run.id).eq('status', 'running')
    }
  }
  await background(plan())
  return json({ runId: run.id })
})
