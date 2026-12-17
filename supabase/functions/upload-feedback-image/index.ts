// Stores images and voice notes a customer attaches to feedback on a published preview.
// Public on purpose (customers are not signed in), so it checks everything itself:
// the share link must be published, at most 3 files, images up to 2 MB, voice notes up to 4 MB,
// real image or audio bytes,
// 40 images per preview per hour and 400 per preview in total.
// Files go to the private "feedback-uploads" bucket under <workspace>/<preview>/.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const MAX_FILES = 3
const MAX_BYTES = 2 * 1024 * 1024
const MAX_AUDIO = 4 * 1024 * 1024

function sniff(b: Uint8Array): { ext: string; type: string } | null {
  if (b[0] === 0xff && b[1] === 0xd8) return { ext: 'jpg', type: 'image/jpeg' }
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', type: 'image/png' }
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return { ext: 'webp', type: 'image/webp' }
  // Voice notes: WebM (Chrome, Firefox), Ogg, and MP4 audio (Safari).
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return { ext: 'webm', type: 'audio/webm' }
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return { ext: 'ogg', type: 'audio/ogg' }
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return { ext: 'm4a', type: 'audio/mp4' }
  return null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  if (Number(req.headers.get('content-length') ?? 0) > MAX_FILES * MAX_AUDIO + 100_000) return json({ error: 'Upload is too large' }, 413)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const slug = String(form.get('slug') ?? '')
  const files = form.getAll('file').filter((f): f is File => f instanceof File).slice(0, MAX_FILES)
  if (!/^[a-z0-9-]{8,60}$/.test(slug) || files.length === 0) return json({ error: 'Missing link or image' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: preview } = await db.from('previews').select('id, workspace_id').eq('share_slug', slug).eq('status', 'published').maybeSingle()
  if (!preview) return json({ error: 'Preview not found' }, 404)

  // Brake on stored files, not on responses, so uploads without a response still count:
  // at most 40 images per preview per hour and 400 in total.
  const folder = `${preview.workspace_id}/${preview.id}`
  const { data: stored } = await db.storage.from('feedback-uploads').list(folder, { limit: 1000, sortBy: { column: 'created_at', order: 'desc' } })
  const hourAgo = Date.now() - 3600_000
  const lastHour = (stored ?? []).filter((o) => o.created_at && Date.parse(o.created_at) > hourAgo).length
  if ((stored?.length ?? 0) + files.length > 400 || lastHour + files.length > 40) return json({ error: 'Too many uploads, try again later' }, 429)

  const paths: string[] = []
  for (const f of files) {
    if (f.size > MAX_AUDIO) return json({ error: 'Each file must be under 4 MB' }, 413)
    const bytes = new Uint8Array(await f.arrayBuffer())
    const kind = sniff(bytes)
    if (!kind) return json({ error: 'Only JPG, PNG or WebP images, or a voice note' }, 415)
    if (kind.type.startsWith('image/') && f.size > MAX_BYTES) return json({ error: 'Each image must be under 2 MB' }, 413)
    const path = `${preview.workspace_id}/${preview.id}/${crypto.randomUUID()}.${kind.ext}`
    const { error } = await db.storage.from('feedback-uploads').upload(path, bytes, { contentType: kind.type })
    if (error) return json({ error: 'Could not store the image' }, 500)
    paths.push(path)
  }
  return json({ paths })
})
