import { AlertTriangle, ImageOff, ImagePlus, Loader2, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { Dialog } from '../components/ui/Dialog'
import { uploadPromptImage } from '../data/api'
import { keyFor, listApiKeys } from '../data/apiKeys'
import { MAX_MADE, MAX_UPLOADS, UPLOAD_ROLES, addUpload, imageJob, listUploads, makeImage, removeUpload, updateUpload, type BrandUpload, type ImageShape, type UploadRole, type UploadUse } from '../data/promptEngine'
import type { BrandRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/useAsync'

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const roleLabel = (r: UploadRole) => UPLOAD_ROLES.find((x) => x[0] === r)?.[1] ?? 'Photo'

/** The business's own logo and photos, plus images the agency made here. Every saved image gets a temporary
 * public link in the written prompt, so the website builder can open it. */
export function BusinessPhotos({ brand }: { brand: BrandRow }) {
  const [tick, setTick] = useState(0)
  const list = useAsync(() => listUploads(brand.id), [brand.id, tick], { keep: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [maker, setMaker] = useState<{ from: string[]; prompt: string } | null>(null)
  const rows = list.data ?? []
  const uploads = rows.filter((u) => u.source !== 'generated')
  const made = rows.filter((u) => u.source === 'generated')
  const room = MAX_UPLOADS - uploads.length
  const closeMaker = useCallback(() => setMaker(null), [])
  const refresh = useCallback(() => setTick((t) => t + 1), [])

  async function add(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    setBusy(true)
    try {
      for (const f of Array.from(files).slice(0, room)) {
        await addUpload(brand.workspace_id, brand.id, f, uploads.length === 0 && /logo/i.test(f.name) ? 'logo' : 'photo')
      }
      if (files.length > room) setError(`Only ${MAX_UPLOADS} images per business. We added the first ${room}.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not upload that image.')
    }
    setBusy(false)
    setTick((t) => t + 1)
  }

  async function change(id: string, patch: Parameters<typeof updateUpload>[1]) {
    setError(null)
    try {
      await updateUpload(id, patch)
      setTick((t) => t + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save that change.')
    }
  }

  const tile = (u: BrandUpload) => (
    <li key={u.id} className="flex gap-3 rounded-lg border border-line p-2">
      <div className={cn('relative size-20 shrink-0 overflow-hidden rounded-md border border-line', u.role === 'logo' ? 'bg-app' : 'bg-[#202124]')}>
        {u.url ? <img src={u.url} alt={roleLabel(u.role)} className={cn('size-full', u.role === 'logo' ? 'object-contain p-1' : 'object-cover')} /> : <ImageOff className="m-auto mt-6 text-ink-3" size={18} />}
        {u.source === 'generated' && <span className="absolute left-1 top-1 rounded-full bg-[#F3E8FD] px-1.5 py-px text-[9px] font-semibold text-[#9334E6]">Made</span>}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-1">
          <select aria-label="What it shows" value={u.role} onChange={(e) => change(u.id, { role: e.target.value as UploadRole })} className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface px-1.5 text-xs">
            {UPLOAD_ROLES.filter(([id]) => u.source !== 'generated' || id !== 'logo').map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>
          <button type="button" aria-label="Remove image" onClick={() => removeUpload(u.id).then(() => setTick((t) => t + 1))} className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-hover hover:text-ink">
            <X size={14} />
          </button>
        </div>
        {u.source === 'generated' ? (
          <p className="line-clamp-2 text-[11px] text-ink-3" title={u.made_with ?? ''}>
            Used as is. Deletes itself {u.expires_at ? day(u.expires_at) : 'in 30 days'}.
          </p>
        ) : u.role === 'logo' ? (
          <p className="text-[11px] text-ink-3">Used as is. Never redrawn.</p>
        ) : (
          <div role="radiogroup" aria-label="How to use it" className="flex rounded-md border border-line text-[11px]">
            {([['as_is', 'Use as is'], ['regenerate', 'New image from it']] as Array<[UploadUse, string]>).map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={u.use === id} onClick={() => change(u.id, { use: id })} className={cn('flex-1 px-1.5 py-1', u.use === id ? 'bg-selected font-semibold text-action' : 'text-ink-2 hover:bg-hover')}>
                {label}
              </button>
            ))}
          </div>
        )}
        <input aria-label="Note" defaultValue={u.note} maxLength={300} placeholder="Note (optional)" onBlur={(e) => e.target.value !== u.note && change(u.id, { note: e.target.value })} className="h-7 w-full rounded-md border border-line bg-surface px-1.5 text-[11px]" />
        {u.source !== 'generated' && u.role !== 'logo' && u.use === 'regenerate' && (
          <button type="button" onClick={() => setMaker({ from: [u.storage_path], prompt: 'A new version of this photo with the same subject, people and setting. Better light and composition.' })} className="inline-flex h-7 items-center gap-1 rounded-md bg-[#F3E8FD] px-2 text-[11px] font-semibold text-[#9334E6] hover:bg-[#EADCFB]">
            <Sparkles size={12} /> Make it now
          </button>
        )}
      </div>
    </li>
  )

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold">Their logo and photos</h4>
          <p className="text-xs text-ink-2">Upload what the business gave you, or make new images. The prompt gives the website builder a link to open each one.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMaker({ from: [], prompt: '' })} disabled={made.length >= MAX_MADE} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D7B8F5] bg-[#F8F1FE] px-3 text-sm font-medium text-[#7B22C9] hover:bg-[#F3E8FD] disabled:opacity-50">
            <Sparkles size={14} /> Make an image
          </button>
          {room > 0 && (
            <label className={cn('inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-sm font-medium hover:bg-hover', busy && 'pointer-events-none opacity-60')}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />} Upload images
              <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = '' }} />
            </label>
          )}
        </div>
      </div>
      {error && <p role="alert" className="mt-2 rounded-sm bg-[#FCE8E6] px-3 py-2 text-xs text-red-ink">{error}</p>}
      {uploads.length > 0 && <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{uploads.map(tile)}</ul>}
      {made.length > 0 && (
        <>
          <p className="mt-4 text-xs font-semibold text-ink-2">Images you made ({made.length} of {MAX_MADE})</p>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{made.map(tile)}</ul>
        </>
      )}
      {rows.length > 0 && <p className="mt-2 text-[11px] text-ink-3">"New image from it" means the builder makes a fresh image with the same subject and feel, unless you make one here first. Image links in a prompt stay live for 7 days after you last copy it, then delete themselves. Copy again to bring them back.</p>}
      {maker && <MakeImageDialog brand={brand} library={rows} start={maker} onClose={closeMaker} onMade={refresh} />}
    </Card>
  )
}

const SHAPES: Array<[ImageShape, string, string]> = [['landscape', 'Wide', 'w-12 h-8'], ['square', 'Square', 'size-9'], ['portrait', 'Tall', 'w-8 h-12']]
const IDEAS = ['Wide hero photo with calm space on the left for a headline', 'Brighter, cleaner version with natural light', 'Professional portrait of the same people', 'Their product in use by a happy customer', 'Inviting view of the space, warm evening light']

/** Make one new image: ① start from images (optional) ② describe it ③ pick a shape. Runs on the agency's OpenAI key. */
function MakeImageDialog({ brand, library, start, onClose, onMade }: { brand: BrandRow; library: BrandUpload[]; start: { from: string[]; prompt: string }; onClose: () => void; onMade: () => void }) {
  const keys = useAsync(() => listApiKeys(brand.workspace_id), [brand.workspace_id])
  const key = keys.data ? keyFor(keys.data, brand.id, 'images') : null
  // Demo mode has no keys, so it never blocks.
  const noKey = !!supabase && !!keys.data && !key
  const [from, setFrom] = useState<string[]>(start.from)
  const [refs, setRefs] = useState<Array<{ path: string; url: string }>>([])
  const [prompt, setPrompt] = useState(start.prompt)
  const [shape, setShape] = useState<ImageShape>('landscape')
  const [role, setRole] = useState<UploadRole>('photo')
  const [state, setState] = useState<{ kind: 'idle' } | { kind: 'working'; job: string; since: number } | { kind: 'done'; uploadId: string | null } | { kind: 'error'; message: string; setup?: boolean }>({ kind: 'idle' })
  const [uploading, setUploading] = useState(false)
  const timer = useRef<number | null>(null)
  const sources = [...library.filter((u) => u.role !== 'logo' && u.url).map((u) => ({ path: u.storage_path, url: u.url!, label: u.source === 'generated' ? 'Made' : roleLabel(u.role) })), ...refs.map((r) => ({ ...r, label: 'Reference' }))]

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current)
  }, [])

  function toggle(path: string) {
    setFrom((f) => (f.includes(path) ? f.filter((p) => p !== path) : f.length >= 4 ? f : [...f, path]))
  }

  async function addRef(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      const path = await uploadPromptImage(brand.workspace_id, brand.id, file)
      setRefs((r) => [...r, { path, url: URL.createObjectURL(file) }])
      setFrom((f) => (f.length >= 4 ? f : [...f, path]))
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Could not add that image.' })
    }
    setUploading(false)
  }

  function poll(job: string, since: number) {
    timer.current = window.setTimeout(async () => {
      try {
        const j = await imageJob(job)
        if (j?.status === 'done') {
          onMade()
          setState({ kind: 'done', uploadId: j.upload_id })
          return
        }
        if (j?.status === 'failed') {
          setState({ kind: 'error', message: j.error ?? 'The image could not be made.' })
          return
        }
        if (Date.now() - since > 4 * 60_000) {
          setState({ kind: 'error', message: 'This is taking too long. Check back in a minute, or try again.' })
          return
        }
      } catch {
        /* try again on the next tick */
      }
      poll(job, since)
    }, 3000)
  }

  async function go() {
    setState({ kind: 'idle' })
    try {
      const job = await makeImage(brand, { prompt: prompt.trim(), sources: from, shape, role })
      const since = Date.now()
      setState({ kind: 'working', job, since })
      poll(job, since)
    } catch (e) {
      setState({ kind: 'error', message: e instanceof Error ? e.message : 'Could not start the image.', setup: !!(e as { setup?: boolean }).setup })
    }
  }

  const result = state.kind === 'done' ? library.find((u) => u.id === state.uploadId) : null
  const working = state.kind === 'working'
  const step = (n: number, label: string) => (
    <p className="mb-1.5 flex items-center gap-2 text-sm font-semibold">
      <span className="grid size-5 place-items-center rounded-full bg-action text-[11px] text-white">{n}</span> {label}
    </p>
  )

  return (
    <Dialog open onClose={onClose} title="Make a new image" description="Start from their photos or a reference, describe what you want, and it joins this business's images.">
      {state.kind === 'done' ? (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-lg border border-line bg-[#202124]">
            {result?.url ? <img src={result.url} alt="The new image" className="max-h-80 w-full object-contain" /> : <div className="grid h-48 place-items-center text-sm text-white/80"><Loader2 className="animate-spin" /></div>}
          </div>
          <p className="text-sm text-ink-2">Saved to this business's images. The next prompt you write links to it.</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setState({ kind: 'idle' })}>Make another</Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <section>
            {step(1, 'Start from (optional, up to 4)')}
            <div className="flex flex-wrap gap-2">
              {sources.map((s) => {
                const on = from.includes(s.path)
                return (
                  <button key={s.path} type="button" aria-pressed={on} onClick={() => toggle(s.path)} disabled={working} className={cn('relative size-16 overflow-hidden rounded-md border-2', on ? 'border-action' : 'border-transparent opacity-80 hover:opacity-100')} title={s.label}>
                    <img src={s.url} alt={s.label} className="size-full object-cover" />
                    {on && <span className="absolute right-0.5 top-0.5 grid size-4 place-items-center rounded-full bg-action text-[10px] font-bold text-white">{from.indexOf(s.path) + 1}</span>}
                  </button>
                )
              })}
              <label className={cn('grid size-16 cursor-pointer place-items-center rounded-md border border-dashed border-line-strong text-center text-[10px] text-ink-2 hover:bg-hover', (uploading || working) && 'pointer-events-none opacity-60')}>
                <span className="flex flex-col items-center gap-0.5">{uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}Reference</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { addRef(e.target.files?.[0]); e.target.value = '' }} />
              </label>
            </div>
            <p className="mt-1 text-[11px] text-ink-3">{from.length ? `Made from ${from.length} image${from.length > 1 ? 's' : ''}.` : 'Nothing picked: made from your words alone.'} References are used only to make this image.</p>
          </section>
          <section>
            {step(2, 'Describe it')}
            <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} maxLength={2000} rows={3} disabled={working} placeholder="What should the image show?" className="w-full rounded-md border border-line bg-surface px-2.5 py-2 text-sm focus:border-action focus:outline-none" />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {IDEAS.map((i) => (
                <button key={i} type="button" disabled={working} onClick={() => setPrompt(i)} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-2 hover:bg-hover">{i}</button>
              ))}
            </div>
          </section>
          <section>
            {step(3, 'Shape and use')}
            <div className="flex flex-wrap items-end gap-2">
              {SHAPES.map(([id, label, box]) => (
                <button key={id} type="button" aria-pressed={shape === id} disabled={working} onClick={() => setShape(id)} className={cn('flex h-[76px] w-[72px] flex-col items-center justify-end gap-1.5 rounded-lg border pb-1.5 text-[11px]', shape === id ? 'border-action bg-selected font-semibold text-action' : 'border-line text-ink-2 hover:bg-hover')}>
                  <span className={cn('rounded-sm border-2', box, shape === id ? 'border-action bg-action/10' : 'border-ink-3')} />
                  {label}
                </button>
              ))}
              <select aria-label="What it shows" value={role} disabled={working} onChange={(e) => setRole(e.target.value as UploadRole)} className="ml-auto h-9 rounded-md border border-line bg-surface px-2 text-sm">
                {UPLOAD_ROLES.filter(([id]) => id !== 'logo').map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
            </div>
          </section>
          {state.kind === 'error' && (
            <p role="alert" className="flex items-start gap-1.5 rounded-sm bg-[#FCE8E6] px-3 py-2 text-xs text-red-ink">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> <span>{state.message} {state.setup && <Link to="/settings" className="font-semibold underline">Open Agency settings</Link>}</span>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-[11px] text-ink-3">
              {noKey ? (
                <>No OpenAI key yet. <Link to="/settings" className="font-semibold text-action underline">Add one in Agency settings</Link>.</>
              ) : key ? (
                `Runs on your OpenAI key ending ${key.last4}. OpenAI bills you. Deletes itself after 30 days.`
              ) : (
                'Runs on your own OpenAI key.'
              )}
            </p>
            <Button onClick={go} disabled={working || prompt.trim().length < 3 || noKey}>
              {working ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} {working ? 'Making, about a minute' : 'Make image'}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  )
}
