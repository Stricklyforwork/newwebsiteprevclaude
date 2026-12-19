// Run with: node --test tests/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanupImages, keepLinks, linkNames, publishImages } from '../supabase/functions/_shared/imageLinks.ts'

// deno-lint-ignore no-explicit-any
;(globalThis as any).Deno = { env: { get: (k: string) => (k === 'SUPABASE_URL' ? 'https://x.supabase.co' : undefined) } }

const WS = '11111111-1111-1111-1111-111111111111'
const BR = '22222222-2222-2222-2222-222222222222'

type Row = Record<string, unknown>
/** A tiny stand-in for the Supabase client: tables in memory, storage as a map of bucket/path. */
function fakeDb() {
  const tables: Record<string, Row[]> = { prompt_image_links: [], brand_uploads: [], image_jobs: [] }
  const files = new Map<string, Blob>()
  function query(table: string) {
    const filters: Array<(r: Row) => boolean> = []
    let op: 'select' | 'update' | 'delete' | 'insert' = 'select'
    let patch: Row = {}
    let limit = Infinity
    const rows = () => tables[table].filter((r) => filters.every((f) => f(r)))
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      not: (k: string, _o: string, _v: unknown) => (filters.push((r) => r[k] != null), q),
      lt: (k: string, v: string) => (filters.push((r) => r[k] != null && String(r[k]) < v), q),
      limit: (n: number) => ((limit = n), q),
      update: (p: Row) => ((op = 'update'), (patch = p), q),
      delete: () => ((op = 'delete'), q),
      insert: (row: Row) => {
        tables[table].push({ ...row })
        return Promise.resolve({ error: null })
      },
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null }),
      then: (res: (v: unknown) => void) => {
        if (op === 'update') rows().forEach((r) => Object.assign(r, patch))
        else if (op === 'delete') tables[table] = tables[table].filter((r) => !rows().includes(r))
        res({ data: rows().slice(0, limit), error: null })
      },
    }
    return q
  }
  const storage = {
    from: (bucket: string) => ({
      download: async (path: string) => (files.has(`${bucket}/${path}`) ? { data: files.get(`${bucket}/${path}`), error: null } : { data: null, error: { message: 'missing' } }),
      upload: async (path: string, body: Blob) => (files.set(`${bucket}/${path}`, body), { error: null }),
      remove: async (paths: string[]) => (paths.forEach((p) => files.delete(`${bucket}/${p}`)), { error: null }),
    }),
  }
  return { db: { from: query, storage } as never, tables, files }
}

test('image links: names are found in prompt text, once each', () => {
  const t = 'see https://x.supabase.co/storage/v1/object/public/prompt-links/abcdefghijklmnopqrstuvwx.jpg and again https://x.supabase.co/storage/v1/object/public/prompt-links/abcdefghijklmnopqrstuvwx.jpg plus /prompt-links/short.jpg'
  assert.deepEqual(linkNames(t), ['abcdefghijklmnopqrstuvwx.jpg'])
})

test('image links: publish copies to the public bucket, reuses the link, and refuses other folders', async () => {
  const { db, tables, files } = fakeDb()
  files.set(`prompt-images/${WS}/${BR}/uploads/a.jpg`, new Blob(['x']))
  const [url, other, svg] = await publishImages(db, WS, BR, [
    { bucket: 'prompt-images', path: `${WS}/${BR}/uploads/a.jpg` },
    { bucket: 'prompt-images', path: `99999999-9999-9999-9999-999999999999/${BR}/uploads/b.jpg` },
    { bucket: 'brand-assets', path: `${WS}/${BR}/snap/a1.svg` },
  ])
  assert.match(url!, /^https:\/\/x\.supabase\.co\/storage\/v1\/object\/public\/prompt-links\/[a-z0-9]{24}\.jpg$/)
  assert.equal(other, null)
  assert.equal(svg, null)
  assert.equal(tables.prompt_image_links.length, 1)
  const [again] = await publishImages(db, WS, BR, [{ bucket: 'prompt-images', path: `${WS}/${BR}/uploads/a.jpg` }])
  assert.equal(again, url)
  assert.equal(tables.prompt_image_links.length, 1)
})

test('image links: cleanup deletes expired copies, keep brings them back for 7 days', async () => {
  const { db, tables, files } = fakeDb()
  files.set(`prompt-images/${WS}/${BR}/uploads/a.jpg`, new Blob(['x']))
  const [url] = await publishImages(db, WS, BR, [{ bucket: 'prompt-images', path: `${WS}/${BR}/uploads/a.jpg` }])
  const name = linkNames(url!)[0]
  tables.prompt_image_links[0].expires_at = new Date(Date.now() - 1000).toISOString()
  const done = await cleanupImages(db)
  assert.equal(done.links, 1)
  assert.equal(files.has(`prompt-links/${name}`), false)
  // Someone else's agency cannot revive it.
  assert.equal((await keepLinks(db, ['someone-else'], `x ${url}`)).live, 0)
  const kept = await keepLinks(db, [WS], `x ${url}`)
  assert.equal(kept.live, 1)
  assert.equal(files.has(`prompt-links/${name}`), true)
  assert.ok(Date.parse(kept.until!) > Date.now() + 6.9 * 86_400_000)
  assert.equal(tables.prompt_image_links[0].removed_at, null)
})

test('image links: made images past 30 days are deleted with their public copy', async () => {
  const { db, tables, files } = fakeDb()
  const path = `${WS}/${BR}/uploads/made-1.jpg`
  files.set(`prompt-images/${path}`, new Blob(['x']))
  tables.brand_uploads.push({ id: 'm1', storage_path: path, expires_at: new Date(Date.now() - 1000).toISOString() }, { id: 'u1', storage_path: `${WS}/${BR}/uploads/keep.jpg`, expires_at: null })
  const [url] = await publishImages(db, WS, BR, [{ bucket: 'prompt-images', path }])
  const done = await cleanupImages(db)
  assert.equal(done.images, 1)
  assert.deepEqual(tables.brand_uploads.map((u) => u.id), ['u1'])
  assert.equal(files.has(`prompt-images/${path}`), false)
  assert.equal(files.has(`prompt-links/${linkNames(url!)[0]}`), false)
  assert.equal(tables.prompt_image_links.length, 0)
})
