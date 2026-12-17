import { ArrowLeft, Bookmark, BookmarkCheck, Check, ChevronDown, Copy, ImagePlus, Loader2, Mic, PenLine, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { PROMPT_TIERS, getPromptRun, listBrandPromptRuns, listStyleGuides, setPromptReference, startPromptRun, uploadPromptImage, type PromptRunResult } from '../data/api'
import type { BrandPromptRow, BrandRow, PromptRunRow, PromptTier, StyleGuideRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'

/** The four layers that go into every prompt, top layer wins. */
export const promptLayers = [
  ['Foundation prompt', 'Set by New Website Preview. The most important layer.'],
  ['Industry style guide', 'Picked for each website, like Barbershops or Lawyers.'],
  ['Your prompt guide', 'Your agency rules, added on top of the style guide.'],
  ['The current website', 'We read their site for services, contact details and tone.'],
] as const

export function LayerStack({ active }: { active?: number }) {
  return (
    <ol className="space-y-1.5">
      {promptLayers.map(([title, body], i) => (
        <li key={title} className={cn('flex gap-3 rounded-sm border px-3 py-2', active === i ? 'border-[#FBBC05] bg-[#FEF7E0]' : 'border-line bg-surface')}>
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-app text-xs font-semibold text-ink-2">{i + 1}</span>
          <span className="min-w-0">
            <span className="block text-sm font-medium">{title}</span>
            <span className="block text-xs text-ink-2">{body}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard?.writeText(text).catch(() => {})
        setDone(true)
        setTimeout(() => setDone(false), 1500)
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />} {done ? 'Copied' : 'Copy'}
    </Button>
  )
}

export function ExampleButton({ p }: { p: BrandPromptRow }) {
  const [on, setOn] = useState(!!p.is_reference)
  return (
    <button
      onClick={async () => {
        setOn(!on)
        await setPromptReference(p.id, !on).catch(() => setOn(on))
      }}
      aria-pressed={on}
      title={on ? 'Saved as an example for this style' : 'Save as an example. Future prompts in this style learn from it.'}
      className={cn('grid size-8 shrink-0 place-items-center rounded-sm hover:bg-hover', on ? 'text-[#9334E6]' : 'text-ink-3')}
    >
      {on ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
      <span className="sr-only">{on ? 'Saved as example' : 'Save as example'}</span>
    </button>
  )
}

function PromptCard({ p }: { p: BrandPromptRow }) {
  const [open, setOpen] = useState(false)
  const tone = { A: '#4285F4', B: '#FF6D01', C: '#9334E6' }[p.variant]
  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold text-white" style={{ background: tone }}>
          {p.variant}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{p.title}</span>
        {p.style_guide_id && <ExampleButton p={p} />}
        <CopyButton text={p.body} />
      </div>
      <pre className={cn('px-4 py-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-ink', !open && 'max-h-56 overflow-hidden')}>{p.body}</pre>
      <button onClick={() => setOpen(!open)} className="mt-auto flex items-center justify-center gap-1 border-t border-line py-2 text-[13px] font-medium text-action hover:bg-hover">
        {open ? 'Show less' : 'Show the whole prompt'} <ChevronDown size={14} className={cn(open && 'rotate-180')} />
      </button>
    </Card>
  )
}

export function PromptResults({ result }: { result: PromptRunResult }) {
  const brief = result.prompts[0]?.brief
  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-3">
        {result.prompts.map((p) => (
          <PromptCard key={p.id} p={p} />
        ))}
      </div>
      {brief && (
        <details className="rounded-sm border border-line bg-surface px-4 py-2 text-sm">
          <summary className="cursor-pointer font-medium">What we learned from their website</summary>
          <p className="mt-2 whitespace-pre-wrap text-ink-2">{brief}</p>
        </details>
      )}
    </div>
  )
}

const steps = ['Style', 'Details', 'Prompts']

function Steps({ at }: { at: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2 text-[13px]">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2">
          {i > 0 && <span className={cn('h-px w-5', i <= at ? 'bg-action' : 'bg-line')} />}
          <span className={cn('grid size-5 place-items-center rounded-full text-[11px] font-semibold', i < at ? 'bg-action text-white' : i === at ? 'bg-action text-white ring-4 ring-selected' : 'bg-hover text-ink-3')}>
            {i < at ? <Check size={11} strokeWidth={3} /> : i + 1}
          </span>
          <span className={cn('font-medium', i === at ? 'text-ink' : 'text-ink-2')}>{s}</span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Pick a style, add notes, and get prompts A, B and C.
 * The run happens on the server, so this polls until it ends.
 */
export function PromptWriter({ brand, onBack, onDone }: { brand: BrandRow; onBack?: () => void; onDone?: (r: PromptRunResult) => void }) {
  const styles = useAsync(() => listStyleGuides(), [])
  const [step, setStep] = useState(0)
  const [styleId, setStyleId] = useState<string | null>(null)
  const [site, setSite] = useState(brand.website_url ?? '')
  const [notes, setNotes] = useState('')
  const [images, setImages] = useState<Array<{ file: File; url: string }>>([])
  const [result, setResult] = useState<PromptRunResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [tier, setTier] = useState<PromptTier>('standard')
  const [progress, setProgress] = useState<PromptRunRow | null>(null)
  const timer = useRef<number | null>(null)

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), [])

  async function write() {
    setError(null)
    setBusy(true)
    setResult(null)
    setProgress(null)
    setStep(2)
    try {
      const imagePaths: string[] = []
      for (const img of images) imagePaths.push(await uploadPromptImage(brand.workspace_id, brand.id, img.file))
      const id = await startPromptRun({ brandId: brand.id, styleGuideId: styleId, websiteUrl: site.trim() || null, notes, imagePaths, tier })
      const started = Date.now()
      const poll = async () => {
        const r = await getPromptRun(id).catch(() => null)
        if (r) setProgress(r.run)
        if (r?.run.status === 'done') {
          setResult(r)
          setBusy(false)
          onDone?.(r)
          return
        }
        if (r?.run.status === 'failed') {
          setError(r.run.error ?? 'The writer could not finish.')
          setBusy(false)
          return
        }
        if (Date.now() - started > 10 * 60_000) {
          setError('This is taking too long. Check the Prompts tab on the brand in a few minutes.')
          setBusy(false)
          return
        }
        timer.current = window.setTimeout(poll, 3000)
      }
      poll()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the writer.')
      setBusy(false)
    }
  }

  const byIndustry = new Map<string, StyleGuideRow[]>()
  for (const s of styles.data ?? []) byIndustry.set(s.industry, [...(byIndustry.get(s.industry) ?? []), s])
  const picked = styles.data?.find((s) => s.id === styleId)

  const back = step > 0 ? () => setStep(step - 1) : onBack

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Steps at={step} />
        {back && !busy && (
          <Button variant="ghost" size="sm" onClick={back}>
            <ArrowLeft size={14} /> Back
          </Button>
        )}
      </div>

      {step === 0 && (
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold">Pick a style for {brand.name}</h3>
            <p className="text-sm text-ink-2">The style guide shapes the look. Your prompt guide and their website get added on top.</p>
          </div>
          {styles.data === null ? (
            <Loader2 className="animate-spin text-ink-3" />
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...byIndustry].map(([industry, list]) =>
                list.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setStyleId(s.id)}
                    aria-pressed={styleId === s.id}
                    className={cn('rounded-sm border px-3 py-2.5 text-left hover:border-line-strong', styleId === s.id ? 'border-action bg-selected/50 ring-2 ring-action/20' : 'border-line bg-surface')}
                  >
                    <span className="block text-sm font-semibold">{industry}</span>
                    <span className="block text-xs text-ink-2">{s.name}</span>
                  </button>
                )),
              )}
              <button
                onClick={() => setStyleId(null)}
                aria-pressed={styleId === null}
                className={cn('rounded-sm border px-3 py-2.5 text-left hover:border-line-strong', styleId === null ? 'border-action bg-selected/50 ring-2 ring-action/20' : 'border-dashed border-line bg-surface')}
              >
                <span className="block text-sm font-semibold">Let the writer choose</span>
                <span className="block text-xs text-ink-2">Picks a style from what they sell</span>
              </button>
            </div>
          )}
          <div className="flex justify-end">
            <Button onClick={() => setStep(1)}>Continue</Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h3 className="text-base font-semibold">Anything we should know?</h3>
            <p className="text-sm text-ink-2">Style: {picked ? `${picked.industry}, ${picked.name}` : 'the writer chooses'}.</p>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium">Their current website</span>
            <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="theirbusiness.com (leave empty if they have none)" className="h-10 w-full rounded-sm border border-line bg-surface px-3 text-[15px] focus:border-action focus:outline-none" />
          </label>
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="pw-notes" className="text-[13px] font-medium">
                Notes for this website (optional)
              </label>
              <Dictate onText={(t) => setNotes((n) => (n ? `${n.trimEnd()} ${t}` : t).slice(0, 4000))} />
            </div>
            <textarea id="pw-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} rows={4} placeholder="They want online booking. Use their blue. Mention 20 years in business." className="w-full rounded-sm border border-line bg-surface px-3 py-2 text-[15px] focus:border-action focus:outline-none" />
          </div>
          <div>
            <span className="mb-1.5 block text-[13px] font-medium">Reference images (up to 3, optional)</span>
            <div className="flex flex-wrap gap-2">
              {images.map((img, i) => (
                <div key={img.url} className="relative size-20 overflow-hidden rounded-sm border border-line">
                  <img src={img.url} alt={`Reference ${i + 1}`} className="size-full object-cover" />
                  <button aria-label={`Remove reference ${i + 1}`} onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-black/60 text-white">
                    <X size={12} />
                  </button>
                </div>
              ))}
              {images.length < 3 && (
                <label className="grid size-20 cursor-pointer place-items-center rounded-sm border border-dashed border-line text-ink-2 hover:border-line-strong hover:text-ink">
                  <ImagePlus size={20} />
                  <span className="sr-only">Add a reference image</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = [...(e.target.files ?? [])].filter((f) => f.size <= 4 * 1024 * 1024 && /image\/(jpeg|png|webp)/.test(f.type))
                      setImages([...images, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 3))
                      e.target.value = ''
                    }}
                  />
                </label>
              )}
            </div>
            <p className="mt-1 text-xs text-ink-2">Screenshots of sites or designs you like. JPG, PNG or WebP, 4 MB each.</p>
          </div>
          <TierPicker value={tier} onChange={setTier} />
          <div className="flex justify-end">
            <Button onClick={write}>
              <PenLine size={16} /> Write {PROMPT_TIERS.find((t) => t.id === tier)!.name} prompts A, B and C
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {busy && (
            <Card className="flex items-center gap-3 px-5 py-4">
              <Loader2 size={20} className="animate-spin text-action" />
              <div>
                <p className="text-sm font-medium">{runStage(progress)}</p>
                <p className="text-xs text-ink-2">{PROMPT_TIERS.find((t) => t.id === tier)!.time}. You can leave this page. The prompts save to the brand.</p>
              </div>
            </Card>
          )}
          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-sm bg-[#FCE8E6] px-4 py-3 text-sm text-red-ink">
              <span>{error}</span>
              <Button size="sm" variant="secondary" onClick={write}>
                <RotateCcw size={14} /> Try again
              </Button>
            </div>
          )}
          {result && <PromptResults result={result} />}
        </div>
      )}
    </div>
  )
}

/** A short line on where a run is. */
export function runStage(run: PromptRunRow | null) {
  if (!run || run.status !== 'running') return 'Reading their website'
  const done = run.parts_done ?? 0
  const all = run.parts_expected ?? 3
  if (!done) return 'Reading their website and planning three directions'
  return `Writing the prompts: ${done} of ${all} parts done`
}

/** Standard, Advanced or Premium. Shows length, what each adds, and what it costs. */
export function TierPicker({ value, onChange }: { value: PromptTier; onChange: (t: PromptTier) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-[13px] font-medium">Prompt length</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {PROMPT_TIERS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChange(t.id)}
            aria-pressed={value === t.id}
            className={cn('flex flex-col rounded-sm border px-3 py-2.5 text-left hover:border-line-strong', value === t.id ? 'border-action bg-selected/50 ring-2 ring-action/20' : 'border-line bg-surface')}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">{t.name}</span>
              <span className="text-[11px] text-ink-2">{t.units === 1 ? 'Counts as 1 run' : `Counts as ${t.units} runs`}</span>
            </span>
            <span className="mt-0.5 text-xs font-medium text-ink">{t.chars}</span>
            <span className="mt-1 text-xs text-ink-2">{t.adds}</span>
            <span className="mt-2 text-[11px] text-ink-3">About {t.cost} per run</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** Past prompt runs for a brand, newest first. */
export function PromptHistory({ brandId, tick }: { brandId: string; tick?: number }) {
  const runs = useAsync(() => listBrandPromptRuns(brandId), [brandId, tick])
  const done = (runs.data ?? []).filter((r) => r.prompts.length)
  if (!done.length) return null
  return (
    <div className="space-y-4">
      <h3 className="text-base font-semibold">All prompts for this brand</h3>
      {done.map((r) => (
        <details key={r.run.id} className="rounded-sm border border-line bg-surface">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            Written {timeAgo(r.run.created_at)} {r.run.site_url ? `from ${r.run.site_url}` : ''}
          </summary>
          <div className="border-t border-line p-4">
            <PromptResults result={r} />
          </div>
        </details>
      ))}
    </div>
  )
}

type SpeechResultEvent = { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }
type Recognizer = { lang: string; continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: ((e: SpeechResultEvent) => void) | null; onend: (() => void) | null; onerror: (() => void) | null }

/** Talk instead of typing. Uses the browser's own speech to text, so it only shows where the browser supports it. */
function Dictate({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false)
  const rec = useRef<Recognizer | null>(null)
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
  useEffect(() => () => rec.current?.stop(), [])
  if (!Ctor) return null
  const toggle = () => {
    if (on) {
      rec.current?.stop()
      return
    }
    const r = new Ctor()
    r.lang = navigator.language || 'en-US'
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) onText(e.results[i][0].transcript.trim())
    }
    r.onend = () => setOn(false)
    r.onerror = () => setOn(false)
    rec.current = r
    r.start()
    setOn(true)
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={on} className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium', on ? 'bg-[#FCE8E6] text-red-ink' : 'text-action hover:bg-hover')}>
      <Mic size={14} className={cn(on && 'animate-pulse')} /> {on ? 'Listening. Tap to stop' : 'Talk instead'}
    </button>
  )
}
