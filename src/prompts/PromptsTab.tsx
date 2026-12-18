import { AlertTriangle, Check, ExternalLink, Hammer, KeyRound, Loader2, PenLine, RotateCcw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BuildButton, BuildRequests } from '../components/BuildRequests'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { getStudioUrl } from '../data/api'
import { COVERAGE_LABEL, TIER_INFO, continueConcept, creditSettings, listRuns, myCredits, renameConcept, retryConcept, type ConceptRow, type CreditSettings, type CreditState, type RunDetail } from '../data/promptEngine'
import type { BrandPromptRow, BrandRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { SaveExampleButton } from './ExampleDialog'
import { ConceptDot, CopyButton, CreditLine, DownloadButton, PromptWriter } from './PromptWriter'
import { RunTracker } from './RunTracker'
import { BrandUsage } from './UsageSummary'

const tierName = (t?: string | null) => TIER_INFO.find((x) => x.id === (t ?? 'standard'))?.name ?? 'Standard'

export function runLabel(r: RunDetail) {
  const n = r.concepts.length || r.prompts.length
  if (r.run.engine === 'v1-continuation') return `Follow-up prompt, written ${timeAgo(r.run.created_at)}`
  return `${tierName(r.run.tier)}, ${n} concept${n === 1 ? '' : 's'}, written ${timeAgo(r.run.created_at)}${r.run.engine === 'legacy' ? ' (older format)' : ''}`
}

/** Opens the slim prompts panel as its own narrow window on the left of the screen. */
export function openPromptPanel(brandId: string) {
  const w = 440
  const h = window.screen.availHeight
  const url = `${location.origin}${location.pathname}#/prompt-panel/${brandId}`
  window.open(url, `nwp-prompts-${brandId}`, `popup,width=${w},height=${h},left=0,top=0`)
}

/** Opens the client's AI Studio in a window to the right of the prompts panel. */
export function openStudio(studioUrl: string, besidePanel: boolean) {
  if (!besidePanel) {
    window.open(studioUrl, '_blank', 'noopener')
    return
  }
  const left = 440
  const w = Math.max(800, window.screen.availWidth - left)
  window.open(studioUrl, 'nwp-ai-studio', `popup,width=${w},height=${window.screen.availHeight},left=${left},top=0,noopener`)
}

/** A concept's name with a Rename button. Saving updates the concept and its prompt together. */
function ConceptName({ name, conceptId, promptId, className, onRenamed }: { name: string; conceptId?: string | null; promptId?: string | null; className?: string; onRenamed?: () => void }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  const [shown, setShown] = useState(name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setShown(name), [name])
  const canRename = Boolean(conceptId || promptId)

  async function save() {
    const next = value.replace(/\s+/g, ' ').trim()
    if (!next) return setError('Give the concept a name')
    if (next === shown) return setEditing(false)
    setSaving(true)
    setError(null)
    try {
      setShown(await renameConcept({ conceptId, promptId }, next))
      setEditing(false)
      onRenamed?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not rename it.')
    } finally {
      setSaving(false)
    }
  }

  if (!editing)
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className={cn('truncate', className)}>{shown}</span>
        {canRename && (
          <button
            type="button"
            onClick={() => {
              setValue(shown)
              setError(null)
              setEditing(true)
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-ink-2 hover:bg-hover hover:text-action"
            aria-label={`Rename ${shown}`}
          >
            <PenLine size={13} /> Rename
          </button>
        )}
      </span>
    )
  return (
    <span className="block">
      <form
        className="flex min-w-0 items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <input
          autoFocus
          value={value}
          maxLength={80}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(false)}
          aria-label="Concept name"
          placeholder="Name this concept"
          className="h-8 min-w-0 flex-1 rounded-md border border-action bg-surface px-2 text-sm font-semibold outline-none ring-2 ring-action/20"
        />
        <Button size="sm" type="submit" disabled={saving}>
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save
        </Button>
        <button type="button" onClick={() => setEditing(false)} className="grid size-8 shrink-0 place-items-center rounded-md text-ink-2 hover:bg-hover" aria-label="Cancel rename">
          <X size={15} />
        </button>
      </form>
      {error && <span className="mt-1 block text-xs text-red-ink">{error}</span>}
    </span>
  )
}

/** Prompt generated, website built and website verified are three different things. Only the first is ours to claim. */
function StateChips() {
  return (
    <div className="flex flex-wrap gap-1.5 text-[11px] font-medium">
      <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[#137333]">Prompt ready</span>
      <span className="rounded-full bg-hover px-2 py-0.5 text-ink-2">Website not built yet</span>
      <span className="rounded-full bg-hover px-2 py-0.5 text-ink-2">Not verified</span>
    </div>
  )
}

const coverageTone: Record<string, { bar: string; chip: string }> = {
  full_copy: { bar: 'border-l-action', chip: 'bg-action text-white' },
  section_direction: { bar: 'border-l-[#7BAAF7]', chip: 'bg-[#D2E3FC] text-[#1A56C4]' },
  template: { bar: 'border-l-[#AECBFA]', chip: 'bg-[#E8F0FE] text-action' },
  architecture_only: { bar: 'border-l-line-strong', chip: 'bg-hover text-ink-2' },
}

/** What the prompt covers, page by page, and what is still needed before launch. */
function Coverage({ c }: { c: ConceptRow }) {
  const comp = c.completion
  const [open, setOpen] = useState(false)
  if (!comp?.pages?.length) return null
  const counts = (['full_copy', 'section_direction', 'template', 'architecture_only'] as const).map((k) => [k, comp.pages!.filter((p) => p.coverage === k).length] as const).filter(([, n]) => n > 0)
  const needs: Array<[string, string[]]> = [
    ['Photos and files', comp.unresolved_assets ?? []],
    ['Connections to set up', comp.unresolved_integrations ?? []],
    ['Facts to confirm', comp.fact_warnings ?? []],
  ]
  const needCount = needs.reduce((n, [, l]) => n + l.length, 0)
  const pages = open ? comp.pages : comp.pages.slice(0, 6)
  return (
    <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">What this prompt covers</p>
          <span className="text-xs text-ink-2">{comp.pages.length} pages</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {counts.map(([k, n]) => (
            <span key={k} className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-semibold', coverageTone[k].chip)}>
              {n} {COVERAGE_LABEL[k]}
            </span>
          ))}
        </div>
        <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
          {pages.map((p) => (
            <li key={p.page_id + p.route} className={cn('rounded-md border border-l-4 border-line bg-surface px-3 py-1.5', coverageTone[p.coverage]?.bar)}>
              <span className="block truncate text-[13px] font-medium">{p.title}</span>
              <span className="flex items-center justify-between gap-2 text-[11px] text-ink-3">
                <span className="truncate">{p.route}</span>
                <span className="shrink-0">{COVERAGE_LABEL[p.coverage]}</span>
              </span>
            </li>
          ))}
        </ul>
        {comp.pages.length > 6 && (
          <button type="button" onClick={() => setOpen(!open)} className="mt-2 text-[13px] font-medium text-action hover:underline">
            {open ? 'Show fewer' : `Show all ${comp.pages.length} pages`}
          </button>
        )}
      </Card>
      <Card className="p-4">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <span className={cn('grid size-6 place-items-center rounded-full', needCount ? 'bg-[#FEF7E0] text-[#B06000]' : 'bg-[#E6F4EA] text-[#137333]')}>{needCount ? <AlertTriangle size={13} /> : <Check size={13} />}</span>
          {needCount ? `${needCount} thing${needCount === 1 ? '' : 's'} to sort out before launch` : 'Nothing missing before launch'}
        </p>
        {needCount > 0 && (
          <div className="mt-3 space-y-3">
            {needs
              .filter(([, l]) => l.length)
              .map(([title, list]) => (
                <div key={title}>
                  <p className="text-[11px] font-semibold tracking-wide text-ink-2 uppercase">{title}</p>
                  <ul className="mt-1 space-y-1">
                    {list.map((x) => (
                      <li key={x} className="flex gap-2 text-[13px] leading-snug">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-[#F9AB00]" />
                        <span>{x}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        )}
      </Card>
    </div>
  )
}

/** Next steps come from what the prompt really left out. */
function NextSteps({ brand, c, p, settings, credits, onStarted }: { brand: BrandRow; c: ConceptRow; p: BrandPromptRow; settings: CreditSettings | null; credits: CreditState | null; onStarted: () => void }) {
  const items = c.completion?.deferred_items ?? []
  const [picked, setPicked] = useState<string[]>([])
  const [request, setRequest] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const key = useRef(crypto.randomUUID().replace(/-/g, ''))
  if (!items.length) return null
  const cost = settings?.continuation_credits ?? 1
  return (
    <Card className="space-y-2 px-4 py-3">
      <p className="text-sm font-semibold">Add more with a follow-up prompt</p>
      <p className="text-xs text-ink-2">After you build this concept in AI Studio, a follow-up prompt adds the parts below to the same site. It keeps the brand, menu and design. Pick what to add.</p>
      <ul className="grid gap-2 sm:grid-cols-2">
        {items.map((d) => {
          const on = picked.includes(d.id)
          return (
            <li key={d.id}>
              <label className={cn('flex h-full cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm', on ? 'border-action bg-selected/50' : 'border-line hover:border-line-strong')}>
                <input type="checkbox" className="mt-1 accent-[#4285F4]" checked={on} onChange={(e) => setPicked(e.target.checked ? [...picked, d.id] : picked.filter((x) => x !== d.id))} />
                <span>
                  <span className="font-medium">{d.scope}</span>
                  <span className="block text-xs text-ink-3">{d.reason}</span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <label className="sr-only" htmlFor={`req-${c.id}`}>
        Anything else for the continuation
      </label>
      <input id={`req-${c.id}`} value={request} onChange={(e) => setRequest(e.target.value)} maxLength={2000} placeholder="Anything else for this pass (optional)" className="h-9 w-full rounded-sm border border-line bg-surface px-3 text-sm focus:border-action focus:outline-none" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <CreditLine credits={credits} cost={cost} />
        <Button
          size="sm"
          disabled={!picked.length || busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await continueConcept({ brandId: brand.id, promptId: p.id, deferred: picked, request, idempotencyKey: key.current })
              key.current = crypto.randomUUID().replace(/-/g, '')
              setPicked([])
              setRequest('')
              onStarted()
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not start the continuation.')
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <Loader2 size={14} className="animate-spin" /> : <PenLine size={14} />} Write follow-up prompt
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-red-ink">{error}</p>}
    </Card>
  )
}

/** The prompt text with its headings and lists easy to scan. The copied text stays exact. */
export function PromptText({ text, className }: { text: string; className?: string }) {
  const lines = text.split('\n')
  const heading = (l: string) => {
    const t = l.trim()
    return t.length >= 4 && t.length <= 80 && /[A-Z]/.test(t) && t === t.toUpperCase() && !/^[-*•]/.test(t)
  }
  return (
    <div className={cn('font-sans text-[13.5px] leading-relaxed text-ink', className)}>
      {lines.map((l, i) =>
        heading(l) ? (
          <p key={i} className="mt-4 mb-1 border-b border-line pb-1 text-[12px] font-bold tracking-wide text-action first:mt-0">
            {l.trim()}
          </p>
        ) : /^\s*[-*•]\s+/.test(l) ? (
          <p key={i} className="flex gap-2 pl-1">
            <span className="mt-[9px] size-1.5 shrink-0 rounded-full bg-ink-3" />
            <span>{l.replace(/^\s*[-*•]\s+/, '')}</span>
          </p>
        ) : l.trim() ? (
          <p key={i} className="my-1 whitespace-pre-wrap">
            {l}
          </p>
        ) : (
          <div key={i} className="h-1.5" />
        ),
      )}
    </div>
  )
}

/**
 * Reads concept prompts: pick a run, switch concepts, copy or download the exact text.
 * Used on the Prompts tab and in the slim panel beside AI Studio.
 */
export function PromptReader({ runs, compact, brand, onChange, variant: wanted }: { runs: RunDetail[]; compact?: boolean; brand?: BrandRow; onChange?: () => void; variant?: 'A' | 'B' | 'C' | null }) {
  const ready = runs.filter((r) => r.run.engine !== 'v1-continuation' && (r.prompts.length || r.concepts.length))
  const [runId, setRunId] = useState(ready[0]?.run.id)
  const [variant, setVariant] = useState<'A' | 'B' | 'C'>(wanted ?? 'A')
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (wanted) setVariant(wanted)
  }, [wanted])
  const settings = useAsync(() => creditSettings().catch(() => null), [])
  const credits = useAsync(() => (brand ? myCredits(brand.workspace_id).catch(() => null) : Promise.resolve(null)), [brand?.workspace_id, runs.length])
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const run = ready.find((r) => r.run.id === runId) ?? ready[0]
  if (!run) return null
  const tabs = run.concepts.length ? run.concepts.map((c) => ({ v: c.variant, label: c.label, c, p: run.prompts.find((x) => x.id === c.prompt_id) ?? null })) : run.prompts.map((p) => ({ v: p.variant, label: p.title, c: null as ConceptRow | null, p: p as BrandPromptRow | null }))
  const cur = tabs.find((t) => t.v === variant) ?? tabs[0]
  const p = cur?.p
  const continuations = p ? runs.flatMap((r) => r.prompts).filter((x) => x.parent_id === p.id) : []
  const each = run.run.credits && run.run.concept_count ? Math.floor(run.run.credits / run.run.concept_count) : 0
  const cols = tabs.length === 1 ? 'grid-cols-1' : tabs.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'

  async function again(v: string) {
    setBusy(v)
    setError(null)
    try {
      await retryConcept(run.run.id, v)
      onChange?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start it again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className={cn('flex min-h-0 flex-col gap-3', compact && 'h-full')}>
      {ready.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-ink-2" htmlFor={`run-${compact ? 'p' : 't'}`}>
            Prompt set
          </label>
          <select
            id={`run-${compact ? 'p' : 't'}`}
            value={run.run.id}
            onChange={(e) => {
              setRunId(e.target.value)
              setVariant('A')
            }}
            className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-sm"
          >
            {ready.map((r) => (
              <option key={r.run.id} value={r.run.id}>
                {runLabel(r)}
              </option>
            ))}
          </select>
        </div>
      )}
      <div role="tablist" aria-label="Concepts" className={cn('grid gap-2', compact ? 'grid-cols-3' : cols)}>
        {tabs.map((t) => {
          const on = t.v === cur.v
          const desc = t.c?.short_description || t.p?.description
          return (
            <button
              key={t.v}
              role="tab"
              aria-selected={on}
              onClick={() => {
                setVariant(t.v)
                setFull(false)
              }}
              className={cn('flex min-w-0 items-start gap-2.5 rounded-xl border text-left transition-shadow', compact ? 'px-2.5 py-2' : 'px-3.5 py-3', on ? 'border-action bg-selected/50 ring-2 ring-action/20' : 'border-line bg-surface hover:border-line-strong hover:shadow-card')}
            >
              <ConceptDot v={t.v} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{compact ? `Concept ${t.v}` : t.label}</span>
                {!compact && desc && <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-ink-2">{desc}</span>}
                {!compact && t.p && <span className="mt-1.5 inline-block rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#137333]">Ready, {(t.p.char_count ?? t.p.body.length).toLocaleString()} characters</span>}
              </span>
              {t.c && t.c.status !== 'complete' && (t.c.status === 'failed' ? <AlertTriangle size={14} className="shrink-0 text-red-ink" /> : <Loader2 size={14} className="shrink-0 animate-spin text-action" />)}
            </button>
          )
        })}
      </div>
      {cur.c && cur.c.status === 'failed' ? (
        <Card className="space-y-2 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-red-ink">
            <AlertTriangle size={16} /> Concept {cur.v} could not be delivered
          </p>
          <p className="text-sm text-ink-2">{cur.c.error} Its credits came back to you. The other concepts are safe.</p>
          {!compact && run.run.engine === 'v1' && (
            <Button size="sm" variant="secondary" disabled={busy === cur.v} onClick={() => again(cur.v)}>
              {busy === cur.v ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Try this concept again ({each} credit{each === 1 ? '' : 's'})
            </Button>
          )}
        </Card>
      ) : cur.c && cur.c.status !== 'complete' ? (
        <Card className="space-y-2 px-4 py-3 text-sm">
          {!compact && (
            <div className="flex items-center gap-3">
              <ConceptDot v={cur.v} />
              <span className="min-w-0 flex-1">
                <ConceptName key={cur.c.id} name={cur.c.label} conceptId={cur.c.id} className="text-base font-semibold" onRenamed={onChange} />
              </span>
            </div>
          )}
          <p className="flex items-center gap-3">
            <Loader2 size={18} className="animate-spin text-action" /> {cur.c.status === 'validating' ? 'Checking quality and length' : 'Writing this concept'}. You can rename it now. Your name is kept when it is ready.
          </p>
        </Card>
      ) : p ? (
        <>
          <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b border-line bg-[#F8FAFF] px-4 py-3">
              <ConceptDot v={cur.v} />
              <span className="min-w-0 flex-1">
                {compact ? <span className="block truncate text-base font-semibold">{p.title}</span> : <ConceptName key={p.id} name={p.title} conceptId={cur.c?.id} promptId={p.id} className="text-base font-semibold" onRenamed={onChange} />}
                <span className="block text-xs text-ink-2">
                  {(p.char_count ?? [...p.body].length).toLocaleString()} of 50,000 characters. {tierName(run.run.tier)} depth.
                </span>
              </span>
              {!compact && brand && <SaveExampleButton key={p.id} p={p} workspaceId={brand.workspace_id} industry={run.run.industry_slug} style={run.run.style_slug} />}
              {!compact && <DownloadButton text={p.body} name={`${p.title}`} />}
              <CopyButton text={p.body} label="Copy prompt" />
            </div>
            {!compact && (p.description || cur.c) && (
              <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-2.5">
                {p.description && <p className="min-w-0 flex-1 text-sm text-ink-2">{p.description}</p>}
                {cur.c && <StateChips />}
              </div>
            )}
            <div className={cn('relative overflow-auto px-5 py-4', compact ? 'min-h-0 flex-1' : full ? '' : 'max-h-[420px]')}>
              <PromptText text={p.body} />
              {!compact && !full && <div className="pointer-events-none sticky bottom-0 -mx-5 -mb-4 h-16 bg-gradient-to-t from-surface to-transparent" />}
            </div>
            {!compact && (
              <button type="button" onClick={() => setFull(!full)} className="border-t border-line py-2 text-[13px] font-semibold text-action hover:bg-hover">
                {full ? 'Show less' : 'Show the full prompt'}
              </button>
            )}
          </Card>
          {!compact && cur.c && (
            <>
              <Coverage c={cur.c} />
              {brand && run.run.engine === 'v1' && <NextSteps brand={brand} c={cur.c} p={p} settings={settings.data} credits={credits.data} onStarted={() => onChange?.()} />}
              {continuations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">Follow-up prompts for this concept</p>
                  {continuations.map((x) => (
                    <details key={x.id} className="rounded-lg border border-line bg-surface">
                      <summary className="flex cursor-pointer items-center gap-2 px-4 py-2 text-sm">
                        <span className="flex-1 font-medium">{x.title}</span>
                        <span className="text-xs text-ink-3">{(x.char_count ?? x.body.length).toLocaleString()} characters</span>
                      </summary>
                      <div className="flex justify-end gap-2 border-t border-line px-4 py-2">
                        <DownloadButton text={x.body} name={x.title} />
                        <CopyButton text={x.body} />
                      </div>
                      <div className="max-h-[40vh] overflow-auto px-4 pb-3">
                        <PromptText text={x.body} />
                      </div>
                    </details>
                  ))}
                </div>
              )}
              {run.run.engine === 'v1' && (
                <div className="flex justify-end">
                  <Button size="sm" variant="ghost" disabled={busy === cur.v} onClick={() => again(cur.v)}>
                    {busy === cur.v ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Write concept {cur.v} again ({each} credit{each === 1 ? '' : 's'})
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-2">Nothing here yet.</p>
      )}
      {error && <p role="alert" className="text-sm text-red-ink">{error}</p>}
    </div>
  )
}

/** The big moment: prompts are ready. One clear next step, building it in AI Studio. */
function ReadyBanner({ brand, run, studioUrl, onVault }: { brand: BrandRow; run: RunDetail; studioUrl: string | null | undefined; onVault: () => void }) {
  const done = run.concepts.filter((c) => c.status === 'complete')
  return (
    <div className="overflow-hidden rounded-xl border border-[#34A853]/40 bg-[#F3FBF5]">
      <div className="flex flex-wrap items-center gap-4 px-5 py-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-[#34A853] text-white shadow-card">
          <Check size={24} strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">
            {done.length} prompt{done.length === 1 ? ' is' : 's are'} ready to build
          </p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {done.map((c) => (
              <span key={c.id} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[12px] font-medium shadow-card">
                <ConceptDot v={c.variant} /> {c.label}
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {studioUrl ? (
            <>
              <Link to={`/build/${brand.id}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white shadow-card hover:brightness-110">
                <Hammer size={18} /> Build it in AI Studio
              </Link>
              <Button variant="secondary" onClick={() => window.open(studioUrl, '_blank', 'noopener')}>
                <ExternalLink size={16} /> Open AI Studio
              </Button>
            </>
          ) : studioUrl === null ? (
            <>
              <Link to={`/build/${brand.id}`} className="inline-flex h-11 items-center gap-2 rounded-full bg-action px-5 text-[15px] font-semibold text-white shadow-card hover:brightness-110">
                <Hammer size={18} /> Build it in AI Studio
              </Link>
              <Button variant="secondary" onClick={onVault}>
                <KeyRound size={16} /> Add their AI Studio link
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** Credits left this month, extra credits, or unlimited. */
export function CreditBadge({ workspaceId, tick }: { workspaceId: string; tick?: number }) {
  const c = useAsync(() => myCredits(workspaceId).catch(() => null), [workspaceId, tick], { keep: true })
  const s = useAsync(() => creditSettings().catch(() => null), [])
  if (!c.data) return null
  if (c.data.unlimited) return <span className="rounded-full bg-[#E6F4EA] px-3 py-1 text-xs font-medium text-[#137333]">Unlimited credits</span>
  return (
    <span className="rounded-full bg-app px-3 py-1 text-xs text-ink-2" title={s.data ? `Extra packs: ${s.data.pack_credits} credits for $${(s.data.pack_price_cents / 100).toFixed(0)}` : undefined}>
      <strong className="font-semibold text-ink">{c.data.monthly_left + c.data.extra}</strong> credits ({c.data.monthly_left} of {c.data.monthly} this month{c.data.extra ? ` + ${c.data.extra} extra` : ''})
    </span>
  )
}

/** The brand's Prompts tab: the writer, a live tracker while it runs, then the prompts and one clear next step. */
export function PromptsTab({ brand, workspaceId, canWrite, onVault }: { brand: BrandRow; workspaceId: string; canWrite: boolean; onVault: () => void }) {
  const [tick, setTick] = useState(0)
  const runs = useAsync(() => listRuns(brand.id), [brand.id, tick], { keep: true })
  const studio = useAsync(() => getStudioUrl(brand.id).then((url) => ({ url })), [brand.id])
  const [writing, setWriting] = useState(false)
  const [open, setOpen] = useState<'A' | 'B' | 'C' | null>(null)
  const reader = useRef<HTMLDivElement>(null)
  const list = runs.data ?? []
  const running = list.find((r) => r.run.status === 'running' && r.run.engine !== 'v1-continuation')
  const runningFollowUp = list.find((r) => r.run.status === 'running' && r.run.engine === 'v1-continuation')
  const hasPrompts = list.some((r) => r.prompts.length)
  const newest = list.find((r) => r.run.engine === 'v1' && r.prompts.length)

  // Refresh while a run is still writing, so its progress and result show up.
  useEffect(() => {
    if (!running && !runningFollowUp) return
    const t = window.setTimeout(() => setTick((n) => n + 1), 3000)
    return () => clearTimeout(t)
  }, [running, runningFollowUp, tick])

  if (!canWrite)
    return (
      <div className="space-y-4">
        <BuildRequests brandId={brand.id} workspaceId={workspaceId} />
        <p className="text-sm text-ink-2">Writing your own prompts is part of the Prompt Studio plan.</p>
      </div>
    )

  const openConcept = (v: 'A' | 'B' | 'C') => {
    setOpen(v)
    setTimeout(() => reader.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  return (
    <div className="space-y-4">
      {runs.data === null ? (
        <Loader2 className="animate-spin text-ink-3" />
      ) : writing || (!hasPrompts && !running) ? (
        <Card className="p-5">
          <PromptWriter
            brand={brand}
            onBack={hasPrompts ? () => setWriting(false) : undefined}
            onStarted={() => {
              setWriting(false)
              setTick((n) => n + 1)
            }}
          />
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Prompts for {brand.name}</h3>
            <div className="flex flex-wrap items-center gap-2">
              <CreditBadge workspaceId={workspaceId} tick={tick} />
              <BuildButton brandId={brand.id} workspaceId={workspaceId} />
              <Button variant="secondary" size="sm" onClick={() => setWriting(true)} disabled={!!running}>
                <PenLine size={14} /> Write new concepts
              </Button>
            </div>
          </div>
          <BrandUsage workspaceId={workspaceId} brandId={brand.id} tick={tick} />
          {running && <RunTracker detail={running} onOpen={openConcept} />}
          {runningFollowUp && (
            <Card className="flex items-center gap-3 px-4 py-3 text-sm">
              <Loader2 size={18} className="animate-spin text-action" /> Writing the follow-up prompt. It shows under its concept when ready.
            </Card>
          )}
          {!running && newest && <ReadyBanner brand={brand} run={newest} studioUrl={studio.data ? studio.data.url : undefined} onVault={onVault} />}
          <div ref={reader}>
            <PromptReader key={list.filter((r) => r.prompts.length || r.concepts.length).map((r) => r.run.id).join()} runs={list} brand={brand} variant={open} onChange={() => setTick((n) => n + 1)} />
          </div>
        </>
      )}
    </div>
  )
}
