import { AlertTriangle, ExternalLink, KeyRound, Loader2, PanelLeft, PenLine, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BuildRequests } from '../components/BuildRequests'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { getStudioUrl } from '../data/api'
import { COVERAGE_LABEL, TIER_INFO, continueConcept, creditSettings, listRuns, myCredits, retryConcept, type ConceptRow, type CreditSettings, type CreditState, type RunDetail } from '../data/promptEngine'
import type { BrandPromptRow, BrandRow } from '../lib/database.types'
import { cn } from '../lib/cn'
import { timeAgo } from '../lib/time'
import { useAsync } from '../lib/useAsync'
import { ConceptDot, CopyButton, CreditLine, DownloadButton, ExampleButton, PromptWriter, RunProgress } from './PromptWriter'

const tierName = (t?: string | null) => TIER_INFO.find((x) => x.id === (t ?? 'standard'))?.name ?? 'Standard'

export function runLabel(r: RunDetail) {
  const n = r.concepts.length || r.prompts.length
  if (r.run.engine === 'v1-continuation') return `Continuation, written ${timeAgo(r.run.created_at)}`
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

function Coverage({ c }: { c: ConceptRow }) {
  const comp = c.completion
  if (!comp?.pages?.length) return null
  const tone: Record<string, string> = { architecture_only: 'bg-hover text-ink-2', template: 'bg-[#E8F0FE] text-action', section_direction: 'bg-[#D2E3FC] text-action', full_copy: 'bg-action text-white' }
  return (
    <details className="rounded-sm border border-line bg-surface px-4 py-2 text-sm">
      <summary className="cursor-pointer font-medium">What this prompt covers ({comp.pages.length} pages)</summary>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {comp.pages.map((p) => (
          <li key={p.page_id + p.route} className="flex items-center gap-2 text-xs">
            <span className={cn('w-20 shrink-0 rounded-full px-2 py-0.5 text-center text-[10px] font-semibold', tone[p.coverage])}>{COVERAGE_LABEL[p.coverage]}</span>
            <span className="min-w-0 truncate">
              {p.title} <span className="text-ink-3">{p.route}</span>
            </span>
          </li>
        ))}
      </ul>
      {[...(comp.unresolved_assets ?? []), ...(comp.unresolved_integrations ?? []), ...(comp.fact_warnings ?? [])].length > 0 && (
        <div className="mt-3 border-t border-line pt-2 text-xs text-ink-2">
          <p className="font-semibold text-ink">Still needed before launch</p>
          <ul className="mt-1 list-disc pl-4">
            {[...(comp.unresolved_assets ?? []), ...(comp.unresolved_integrations ?? []), ...(comp.fact_warnings ?? [])].map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </details>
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
      <p className="text-sm font-semibold">Keep building this concept</p>
      <p className="text-xs text-ink-2">A continuation prompt adds to this site and keeps its brand, menu and design.</p>
      <ul className="space-y-1">
        {items.map((d) => (
          <li key={d.id}>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={picked.includes(d.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, d.id] : picked.filter((x) => x !== d.id))} />
              <span>
                {d.scope}
                <span className="block text-xs text-ink-3">{d.reason}</span>
              </span>
            </label>
          </li>
        ))}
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
          {busy ? <Loader2 size={14} className="animate-spin" /> : <PenLine size={14} />} Write continuation
        </Button>
      </div>
      {error && <p role="alert" className="text-xs text-red-ink">{error}</p>}
    </Card>
  )
}

/**
 * Reads concept prompts: pick a run, switch concepts, copy or download the exact text.
 * Used on the Prompts tab and in the slim panel beside AI Studio.
 */
export function PromptReader({ runs, compact, brand, onChange }: { runs: RunDetail[]; compact?: boolean; brand?: BrandRow; onChange?: () => void }) {
  const ready = runs.filter((r) => r.run.engine !== 'v1-continuation' && (r.prompts.length || r.concepts.length))
  const [runId, setRunId] = useState(ready[0]?.run.id)
  const [variant, setVariant] = useState<'A' | 'B' | 'C'>('A')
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
  const cols = tabs.length === 1 ? 'grid-cols-1' : tabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'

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
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`run-${compact ? 'p' : 't'}`}>
          Prompt set
        </label>
        <select
          id={`run-${compact ? 'p' : 't'}`}
          value={run.run.id}
          onChange={(e) => {
            setRunId(e.target.value)
            setVariant('A')
          }}
          className="h-9 min-w-0 flex-1 rounded-sm border border-line bg-surface px-2 text-sm"
        >
          {ready.map((r) => (
            <option key={r.run.id} value={r.run.id}>
              {runLabel(r)}
            </option>
          ))}
        </select>
      </div>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="Concepts" className={cn('grid gap-1.5', cols)}>
          {tabs.map((t) => (
            <button
              key={t.v}
              role="tab"
              aria-selected={t.v === cur.v}
              onClick={() => setVariant(t.v)}
              className={cn('flex min-w-0 items-center gap-2 rounded-sm border px-2.5 py-2 text-left', t.v === cur.v ? 'border-action bg-selected/50' : 'border-line bg-surface hover:border-line-strong')}
            >
              <ConceptDot v={t.v} />
              <span className="min-w-0 truncate text-[13px] font-medium">{compact ? `Concept ${t.v}` : t.label}</span>
              {t.c && t.c.status !== 'complete' && (t.c.status === 'failed' ? <AlertTriangle size={14} className="ml-auto shrink-0 text-red-ink" /> : <Loader2 size={14} className="ml-auto shrink-0 animate-spin text-action" />)}
            </button>
          ))}
        </div>
      )}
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
        <Card className="flex items-center gap-3 px-4 py-3 text-sm">
          <Loader2 size={18} className="animate-spin text-action" /> {cur.c.status === 'validating' ? 'Checking quality and length' : 'Writing this concept'}
        </Card>
      ) : p ? (
        <>
          <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{p.title}</span>
                <span className="block text-xs text-ink-2">
                  {(p.char_count ?? [...p.body].length).toLocaleString()} of 50,000 characters
                </span>
              </span>
              {!compact && <ExampleButton key={p.id} p={p} />}
              {!compact && <DownloadButton text={p.body} name={`${p.title}`} />}
              <CopyButton text={p.body} />
            </div>
            {!compact && (p.description || cur.c) && (
              <div className="space-y-2 border-b border-line px-4 py-2.5">
                {p.description && <p className="text-sm text-ink-2">{p.description}</p>}
                {cur.c && <StateChips />}
              </div>
            )}
            <pre className={cn('overflow-auto px-4 py-3 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-ink', compact ? 'min-h-0 flex-1' : 'max-h-[60vh]')}>{p.body}</pre>
          </Card>
          {!compact && cur.c && (
            <>
              <Coverage c={cur.c} />
              {brand && run.run.engine === 'v1' && <NextSteps brand={brand} c={cur.c} p={p} settings={settings.data} credits={credits.data} onStarted={() => onChange?.()} />}
              {continuations.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">Continuations of this concept</p>
                  {continuations.map((x) => (
                    <details key={x.id} className="rounded-sm border border-line bg-surface">
                      <summary className="flex cursor-pointer items-center gap-2 px-4 py-2 text-sm">
                        <span className="flex-1">{x.title}</span>
                        <span className="text-xs text-ink-3">{(x.char_count ?? x.body.length).toLocaleString()} characters</span>
                      </summary>
                      <div className="flex justify-end gap-2 border-t border-line px-4 py-2">
                        <DownloadButton text={x.body} name={x.title} />
                        <CopyButton text={x.body} />
                      </div>
                      <pre className="max-h-[40vh] overflow-auto px-4 pb-3 font-sans text-[13px] whitespace-pre-wrap">{x.body}</pre>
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

/** The bar on top of the Prompts tab: open AI Studio beside the prompts. */
function StudioBar({ brandId, studioUrl, onVault }: { brandId: string; studioUrl: string | null | undefined; onVault: () => void }) {
  if (studioUrl === undefined) return null
  return (
    <Card className="flex flex-wrap items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Build it in AI Studio</p>
        <p className="text-xs text-ink-2">
          {studioUrl ? 'Opens their AI Studio with your prompts in a slim panel beside it. Copy, paste, done.' : 'Add their AI Studio link in the Vault and this button opens it beside your prompts.'}
        </p>
      </div>
      {studioUrl ? (
        <>
          <Button onClick={() => openPromptPanel(brandId)}>
            <PanelLeft size={16} /> Open AI Studio with prompts
          </Button>
          <Button variant="ghost" size="sm" onClick={() => openStudio(studioUrl, false)}>
            <ExternalLink size={14} /> AI Studio only
          </Button>
        </>
      ) : (
        <Button variant="secondary" onClick={onVault}>
          <KeyRound size={16} /> Add AI Studio link
        </Button>
      )}
    </Card>
  )
}

/** Credits left this month, extra credits, or the unlimited label. */
export function CreditBadge({ workspaceId, tick }: { workspaceId: string; tick?: number }) {
  const c = useAsync(() => myCredits(workspaceId).catch(() => null), [workspaceId, tick])
  const s = useAsync(() => creditSettings().catch(() => null), [])
  if (!c.data) return null
  if (c.data.unlimited) return <span className="rounded-full bg-[#E6F4EA] px-3 py-1 text-xs font-medium text-[#137333]">Unlimited credits{c.data.label ? `: ${c.data.label}` : ''}</span>
  return (
    <span className="rounded-full bg-app px-3 py-1 text-xs text-ink-2" title={s.data ? `Extra packs: ${s.data.pack_credits} credits for $${(s.data.pack_price_cents / 100).toFixed(0)}` : undefined}>
      <strong className="font-semibold text-ink">{c.data.monthly_left + c.data.extra}</strong> credits ({c.data.monthly_left} of {c.data.monthly} this month{c.data.extra ? ` + ${c.data.extra} extra` : ''})
    </span>
  )
}

/** The brand's Prompts tab: newest concepts up front, a button to write more, AI Studio beside them. */
export function PromptsTab({ brand, workspaceId, canWrite, onVault }: { brand: BrandRow; workspaceId: string; canWrite: boolean; onVault: () => void }) {
  const [tick, setTick] = useState(0)
  const runs = useAsync(() => listRuns(brand.id), [brand.id, tick])
  const studio = useAsync(() => getStudioUrl(brand.id).then((url) => ({ url })), [brand.id])
  const [writing, setWriting] = useState(false)
  const list = runs.data ?? []
  const running = list.find((r) => r.run.status === 'running')
  const hasPrompts = list.some((r) => r.prompts.length || r.concepts.length)

  // Refresh while a run is still writing, so its progress and result show up.
  useEffect(() => {
    if (!running || writing) return
    const t = window.setTimeout(() => setTick((n) => n + 1), 4000)
    return () => clearTimeout(t)
  }, [running, writing, tick])

  if (!canWrite)
    return (
      <div className="space-y-4">
        <BuildRequests brandId={brand.id} workspaceId={workspaceId} />
        <p className="text-sm text-ink-2">Writing your own prompts is part of the Prompt Studio plan.</p>
      </div>
    )

  return (
    <div className="space-y-4">
      <StudioBar brandId={brand.id} studioUrl={studio.data ? studio.data.url : undefined} onVault={onVault} />

      {writing || (runs.data && !hasPrompts && !running) ? (
        <Card className="p-5">
          <PromptWriter
            brand={brand}
            onBack={hasPrompts ? () => setWriting(false) : undefined}
            onDone={() => {
              setWriting(false)
              setTick((n) => n + 1)
            }}
          />
        </Card>
      ) : runs.data === null ? (
        <Loader2 className="animate-spin text-ink-3" />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold">Prompts for {brand.name}</h3>
            <div className="flex flex-wrap items-center gap-2">
              <CreditBadge workspaceId={workspaceId} tick={tick} />
              <Button variant="secondary" onClick={() => setWriting(true)}>
                <PenLine size={16} /> Write new concepts
              </Button>
            </div>
          </div>
          {running && running.run.engine !== 'v1-continuation' && !running.concepts.some((c) => c.status === 'complete') && <RunProgress detail={running} />}
          {running?.run.engine === 'v1-continuation' && (
            <Card className="flex items-center gap-3 px-4 py-3 text-sm">
              <Loader2 size={18} className="animate-spin text-action" /> Writing the continuation prompt.
            </Card>
          )}
          <PromptReader key={list.filter((r) => r.prompts.length || r.concepts.length).map((r) => r.run.id).join()} runs={list} brand={brand} onChange={() => setTick((n) => n + 1)} />
        </>
      )}

      <BuildRequests brandId={brand.id} workspaceId={workspaceId} />
    </div>
  )
}
