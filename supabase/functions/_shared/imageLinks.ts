// Temporary public links for prompt images.
// A website builder (Lovable, HighLevel AI Studio) has to open each image a prompt names, but our files are private.
// So each file is copied to the public "prompt-links" bucket under a random name. One link per source file:
// asking again reuses it and pushes its expiry out. Expired copies are deleted by cleanupImages().
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export const LINK_DAYS = 7
export const LINK_BUCKET = 'prompt-links'
const DAY = 86_400_000
const LINK_RE = /\/storage\/v1\/object\/public\/prompt-links\/([a-z0-9]{24}\.(?:jpg|png|webp|gif))/g
const TYPES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }

export type LinkSource = { bucket: 'prompt-images' | 'brand-assets'; path: string }

function randomName(ext: string) {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return `${Array.from(bytes, (b) => abc[b % abc.length]).join('')}.${ext}`
}

export function publicUrl(name: string) {
  return `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/${LINK_BUCKET}/${name}`
}

/** The link names found in a block of text, such as a saved prompt. */
export function linkNames(text: string) {
  return [...new Set([...text.matchAll(LINK_RE)].map((m) => m[1]))]
}

async function copy(db: SupabaseClient, src: LinkSource, name: string) {
  const { data, error } = await db.storage.from(src.bucket).download(src.path)
  if (error || !data) return false
  const ext = name.split('.').pop()!
  const up = await db.storage.from(LINK_BUCKET).upload(name, data, { contentType: TYPES[ext], upsert: true, cacheControl: '3600' })
  return !up.error
}

/** Public links for these files, in the same order. A file that cannot be copied gets null. */
export async function publishImages(db: SupabaseClient, ws: string, brand: string, sources: LinkSource[], days = LINK_DAYS): Promise<Array<string | null>> {
  const until = new Date(Date.now() + days * DAY).toISOString()
  const out: Array<string | null> = []
  for (const src of sources) {
    // Only files from this agency and business, and only formats every builder opens.
    const ext = (src.path.split('.').pop() ?? '').toLowerCase()
    if (!src.path.startsWith(`${ws}/`) || !TYPES[ext]) {
      out.push(null)
      continue
    }
    const { data: row } = await db.from('prompt_image_links').select('name, removed_at, expires_at').eq('source_bucket', src.bucket).eq('source_path', src.path).maybeSingle()
    if (row) {
      const ok = row.removed_at || Date.parse(row.expires_at) < Date.now() ? await copy(db, src, row.name) : true
      if (ok) await db.from('prompt_image_links').update({ expires_at: until, removed_at: null }).eq('name', row.name)
      out.push(ok ? publicUrl(row.name) : null)
      continue
    }
    const name = randomName(ext === 'jpeg' ? 'jpg' : ext)
    if (!(await copy(db, src, name))) {
      out.push(null)
      continue
    }
    const { error } = await db.from('prompt_image_links').insert({ name, workspace_id: ws, brand_id: brand, source_bucket: src.bucket, source_path: src.path, expires_at: until })
    if (error) {
      await db.storage.from(LINK_BUCKET).remove([name])
      out.push(null)
      continue
    }
    out.push(publicUrl(name))
  }
  return out
}

/** Keeps the links named in a prompt alive for another week, restoring any that were already deleted.
 * Only links that belong to one of the given agencies. Returns how many links are live and until when. */
export async function keepLinks(db: SupabaseClient, workspaces: string[], text: string, days = LINK_DAYS) {
  const names = linkNames(text).slice(0, 60)
  if (!names.length) return { live: 0, missing: 0, until: null as string | null }
  const until = new Date(Date.now() + days * DAY).toISOString()
  const { data: rows } = await db.from('prompt_image_links').select('name, workspace_id, source_bucket, source_path, removed_at, expires_at').in('name', names)
  let live = 0
  for (const r of rows ?? []) {
    if (!workspaces.includes(r.workspace_id)) continue
    const needsCopy = !!r.removed_at || Date.parse(r.expires_at) < Date.now()
    if (needsCopy && !(await copy(db, { bucket: r.source_bucket, path: r.source_path }, r.name))) continue
    await db.from('prompt_image_links').update({ expires_at: until, removed_at: null }).eq('name', r.name)
    live++
  }
  return { live, missing: names.length - live, until }
}

/** Deletes expired public copies and expired made images. Safe to run any time, from anywhere. */
export async function cleanupImages(db: SupabaseClient, limit = 200) {
  const now = new Date().toISOString()
  const { data: links } = await db.from('prompt_image_links').select('name').is('removed_at', null).lt('expires_at', now).limit(limit)
  const names = (links ?? []).map((l) => l.name)
  if (names.length) {
    await db.storage.from(LINK_BUCKET).remove(names)
    await db.from('prompt_image_links').update({ removed_at: now }).in('name', names)
  }
  // Made images past their 30 days: the file, its public copy and the library row.
  const { data: made } = await db.from('brand_uploads').select('id, storage_path').not('expires_at', 'is', null).lt('expires_at', now).limit(limit)
  const paths = (made ?? []).map((m) => m.storage_path)
  if (paths.length) {
    await db.storage.from('prompt-images').remove(paths)
    const { data: copies } = await db.from('prompt_image_links').select('name').eq('source_bucket', 'prompt-images').in('source_path', paths)
    if (copies?.length) await db.storage.from(LINK_BUCKET).remove(copies.map((c) => c.name))
    await db.from('prompt_image_links').delete().eq('source_bucket', 'prompt-images').in('source_path', paths)
    await db.from('brand_uploads').delete().in('id', (made ?? []).map((m) => m.id))
  }
  // Old bookkeeping.
  await db.from('prompt_image_links').delete().lt('removed_at', new Date(Date.now() - 90 * DAY).toISOString())
  await db.from('image_jobs').delete().lt('created_at', new Date(Date.now() - 30 * DAY).toISOString())
  return { links: names.length, images: paths.length }
}
