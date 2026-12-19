// prompt-images: makes new images with the agency's own OpenAI key and keeps prompt image links alive.
// Deployed without the gateway JWT check so the hourly cleanup can call it, so it checks the caller itself:
//   generate (signed-in member): make one image from words, library images or reference images. Runs in the background.
//   keep     (signed-in member): keep the image links in a prompt live for another 7 days.
//   cleanup  (anyone): delete expired public copies and expired made images. Harmless to call.
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { cleanupImages, keepLinks } from '../_shared/imageLinks.ts'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const env = (k: string) => Deno.env.get(k) ?? ''
const admin = () => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))

const MADE_DAYS = 30
const MAX_MADE = 24
const PER_HOUR = 30
const SIZES = { square: '1024x1024', landscape: '1536x1024', portrait: '1024x1536' } as const
// Older saved names map to the current API names.
const MODEL_ALIASES: Record<string, string> = { 'gpt-image-2.6': 'gpt-image-2.6-sunburst', 'gpt-image-2.5': 'gpt-image-2.5-sunburst', 'gpt-image-2': 'gpt-image-2.6-sunburst' }
const ROLES = ['photo', 'work', 'team', 'product', 'interior', 'exterior']

// deno-lint-ignore no-explicit-any
function background(p: Promise<any>) {
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime
  if (rt?.waitUntil) rt.waitUntil(p)
  return rt?.waitUntil ? Promise.resolve() : p
}

async function signedIn(auth: string | null) {
  if (!auth) return null
  const asUser = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } })
  const { data: me } = await asUser.auth.getUser()
  return me?.user ? { asUser, userId: me.user.id } : null
}

function openAiError(status: number, body: string) {
  if (status === 401) return 'OpenAI rejected the API key. Check it in Agency settings.'
  if (status === 429) return /quota|billing/i.test(body) ? 'Your OpenAI account is out of credit. Add billing in OpenAI, then try again.' : 'OpenAI is busy. Try again in a minute.'
  if (status === 400 && /safety|moderation|content_policy/i.test(body)) return 'OpenAI declined this image. Try different words or a different source image.'
  if (status === 404 || /model_not_found|does not have access to model|invalid model/i.test(body)) return 'Your OpenAI account cannot use that image model. Pick another model in Agency settings.'
  return `OpenAI could not make the image (${status}). Try again.`
}

function wrapPrompt(business: string, role: string, words: string, sources: number) {
  return [
    `A photograph for the website of ${business}.`,
    sources ? `Use the attached image${sources > 1 ? 's' : ''} as the source: keep the same subject, people, products and setting${sources > 1 ? ', combined naturally' : ''}. Make a new, better image, do not copy the frame.` : '',
    `Subject: ${role === 'photo' ? 'as described' : role}.`,
    `Direction: ${words}`,
    'Professional, natural light, realistic, web-ready. No text, words, watermarks or logos unless asked.',
  ].filter(Boolean).join('\n')
}

async function makeImage(db: SupabaseClient, jobId: string, key: string, model: string, business: string) {
  const { data: job } = await db.from('image_jobs').select('*').eq('id', jobId).single()
  if (!job) return
  try {
    const prompt = wrapPrompt(business, job.role, job.prompt, job.source_paths.length)
    let res: Response
    if (job.source_paths.length) {
      const form = new FormData()
      form.append('model', model)
      form.append('prompt', prompt)
      form.append('size', SIZES[job.shape as keyof typeof SIZES])
      form.append('quality', 'high')
      form.append('output_format', 'jpeg')
      form.append('output_compression', '88')
      for (const p of job.source_paths) {
        const { data } = await db.storage.from('prompt-images').download(p)
        if (!data) throw new Error('One of the source images is gone. Pick it again.')
        form.append('image[]', new File([data], p.split('/').pop()!, { type: data.type || 'image/jpeg' }))
      }
      res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form })
    } else {
      res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, prompt, size: SIZES[job.shape as keyof typeof SIZES], quality: 'high', output_format: 'jpeg', output_compression: 88 }),
      })
    }
    const raw = await res.text()
    if (!res.ok) throw new Error(openAiError(res.status, raw))
    const b64 = (JSON.parse(raw) as { data?: Array<{ b64_json?: string }> }).data?.[0]?.b64_json
    if (!b64) throw new Error('OpenAI sent back no image. Try again.')
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const path = `${job.workspace_id}/${job.brand_id}/uploads/made-${crypto.randomUUID()}.jpg`
    const up = await db.storage.from('prompt-images').upload(path, bytes, { contentType: 'image/jpeg', upsert: false })
    if (up.error) throw new Error('Could not save the new image.')
    const [w, h] = SIZES[job.shape as keyof typeof SIZES].split('x').map(Number)
    const { data: row, error } = await db
      .from('brand_uploads')
      .insert({ workspace_id: job.workspace_id, brand_id: job.brand_id, storage_path: path, role: job.role, use: 'as_is', note: '', width: w, height: h, source: 'generated', made_with: job.prompt, expires_at: new Date(Date.now() + MADE_DAYS * 86_400_000).toISOString(), created_by: job.created_by })
      .select('id')
      .single()
    if (error || !row) {
      await db.storage.from('prompt-images').remove([path])
      throw new Error('Could not save the new image.')
    }
    await db.from('image_jobs').update({ status: 'done', upload_id: row.id, finished_at: new Date().toISOString() }).eq('id', jobId)
  } catch (e) {
    await db.from('image_jobs').update({ status: 'failed', error: (e instanceof Error ? e.message : 'Something went wrong.').slice(0, 300), finished_at: new Date().toISOString() }).eq('id', jobId)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  // deno-lint-ignore no-explicit-any
  let input: Record<string, any>
  try {
    input = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const kind = String(input.kind ?? '')
  const db = admin()

  if (kind === 'cleanup') return json(await cleanupImages(db))

  const me = await signedIn(req.headers.get('Authorization'))
  if (!me) return json({ error: 'Sign in first' }, 401)

  if (kind === 'keep') {
    // RLS on the caller's own client lists the agencies they belong to.
    const { data: wss } = await me.asUser.from('workspaces').select('id')
    const out = await keepLinks(db, (wss ?? []).map((w) => w.id), String(input.text ?? '').slice(0, 200_000))
    background(cleanupImages(db, 50))
    return json(out)
  }

  if (kind === 'generate') {
    const brandId = String(input.brandId ?? '')
    if (!/^[0-9a-f-]{36}$/i.test(brandId)) return json({ error: 'Pick a business first' }, 400)
    const { data: brand } = await me.asUser.from('brands').select('id, workspace_id, name').eq('id', brandId).maybeSingle()
    if (!brand) return json({ error: 'Business not found' }, 404)
    const words = String(input.prompt ?? '').trim().slice(0, 2000)
    if (words.length < 3) return json({ error: 'Describe the image you want.' }, 400)
    const shape = (['square', 'landscape', 'portrait'].includes(input.shape) ? input.shape : 'landscape') as keyof typeof SIZES
    const role = ROLES.includes(input.role) ? String(input.role) : 'photo'
    // Sources: library images and reference images, only from this agency's folder for this business.
    const folder = `${brand.workspace_id}/${brand.id}/`
    const paths = (Array.isArray(input.sources) ? input.sources : []).map(String).filter((p: string) => p.startsWith(folder) && !p.includes('..') && /\.(jpe?g|png|webp)$/i.test(p)).slice(0, 4)

    const { data: k } = await db.rpc('api_key_for', { p_ws: brand.workspace_id, p_brand: brand.id, p_purpose: 'images' })
    const key = (k as Array<{ model: string; api_key: string }> | null)?.[0]
    if (!key?.api_key) return json({ error: 'Add your OpenAI key in Agency settings to make images. Images run on your own key.', setup: true }, 400)

    const since = new Date(Date.now() - 3600_000).toISOString()
    const [{ count: lastHour }, { count: made }] = await Promise.all([
      db.from('image_jobs').select('id', { count: 'exact', head: true }).eq('workspace_id', brand.workspace_id).gte('created_at', since),
      db.from('brand_uploads').select('id', { count: 'exact', head: true }).eq('brand_id', brand.id).eq('source', 'generated'),
    ])
    if ((lastHour ?? 0) >= PER_HOUR) return json({ error: `You made ${PER_HOUR} images in the last hour. Try again soon.` }, 429)
    if ((made ?? 0) >= MAX_MADE) return json({ error: `This business has ${MAX_MADE} made images. Remove some first.` }, 400)

    const model = MODEL_ALIASES[key.model] ?? key.model
    const { data: job, error } = await db
      .from('image_jobs')
      .insert({ workspace_id: brand.workspace_id, brand_id: brand.id, prompt: words, source_paths: paths, shape, role, model, created_by: me.userId })
      .select('id')
      .single()
    if (error || !job) return json({ error: 'Could not start the image.' }, 500)
    await background(makeImage(db, job.id, key.api_key, model, brand.name))
    return json({ jobId: job.id })
  }

  return json({ error: 'Unknown action' }, 400)
})
